import db from './db.js';
import { isIP } from 'node:net';

const CATEGORIES = new Set([
  'Телефондор', 'Компьютерлер', 'Электроника', 'Үй техникасы', 'Кийим жана бут кийим',
  'Үй жана эмерек', 'Балдар дүйнөсү', 'Спорт жана хобби', 'Унаалар', 'Авто тетиктер',
  'Батирлер', 'Үйлөр жана дачалар', 'Жер тилкелери', 'Жумуш', 'Кызматтар', 'Билим берүү',
  'Жаныбарлар', 'Курулуш жана оңдоо', 'Бакча жана чарба', 'Оюн жана консолдор', 'Аксессуарлар'
]);

let timer = null;
let running = false;
const lastAttempt = new Map();

export function allowedImportHosts() {
  return new Set((process.env.IMPORT_ALLOWED_HOSTS || '')
    .split(',').map((host) => host.trim().toLowerCase()).filter(Boolean));
}

export function validatePartnerUrl(value) {
  let url;
  try { url = new URL(String(value || '')); } catch { return { ok: false, message: 'URL дареги туура эмес.' }; }
  const host = url.hostname.toLowerCase();
  const privateHost = host === 'localhost' || host.endsWith('.local') || host === '::1' || host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80:') || (/^(10\.|127\.|192\.168\.|169\.254\.)/.test(host)) || (/^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(host));
  if (url.protocol !== 'https:' || url.username || url.password || isIP(host) || privateHost) {
    return { ok: false, message: 'Маалымат булагы HTTPS болушу керек жана URL ичинде login/password болбошу керек.' };
  }
  const hosts = allowedImportHosts();
  if (!hosts.has(url.hostname.toLowerCase())) {
    return { ok: false, message: `Бул домен уруксат тизмесинде жок. IMPORT_ALLOWED_HOSTS ичинде ${url.hostname} доменин кошуңуз.` };
  }
  return { ok: true, url };
}

function safeImageUrl(value) {
  if (!value) return '';
  const checked = validatePartnerUrl(value);
  return checked.ok ? checked.url.toString() : '';
}

function partnerPayload(payload) {
  if (Array.isArray(payload)) return payload;
  if (payload && Array.isArray(payload.items)) return payload.items;
  throw new Error('JSON feed ичинде items деген массив болушу керек.');
}

async function fetchPartnerItems(source) {
  const items = [];
  const seenUrls = new Set();
  let pageUrl = source.cursor_url || source.url;
  const maxItems = 10_000;
  const maxPages = 10;
  for (let page = 0; page < maxPages && pageUrl && items.length < maxItems; page += 1) {
    const checked = validatePartnerUrl(pageUrl);
    if (!checked.ok) throw new Error(checked.message);
    const normalizedUrl = checked.url.toString();
    if (seenUrls.has(normalizedUrl)) throw new Error('Feed пагинациясында кайталанган URL табылды.');
    seenUrls.add(normalizedUrl);
    const response = await fetch(checked.url, {
      headers: { Accept: 'application/json', 'User-Agent': 'BazarGo-PartnerImporter/1.0' },
      signal: AbortSignal.timeout(15000),
      redirect: 'error'
    });
    if (!response.ok) throw new Error(`Маалымат булагы HTTP ${response.status} кайтарды.`);
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.toLowerCase().includes('application/json') && !contentType.toLowerCase().includes('+json')) {
      throw new Error('Азырынча JSON feed гана колдоого алынат.');
    }
    const declaredBytes = Number(response.headers.get('content-length') || 0);
    if (declaredBytes > 12 * 1024 * 1024) throw new Error('JSON feed 12 MBдан чоң. Булакты бөлүп жүктөңүз.');
    const rawBody = await response.text();
    if (Buffer.byteLength(rawBody, 'utf8') > 12 * 1024 * 1024) throw new Error('JSON feed 12 MBдан чоң. Булакты бөлүп жүктөңүз.');
    let payload;
    try { payload = JSON.parse(rawBody); } catch { throw new Error('JSON feed синтаксиси туура эмес.'); }
    const pageItems = partnerPayload(payload);
    items.push(...pageItems.slice(0, maxItems - items.length));
    const next = Array.isArray(payload) ? '' : String(payload.nextUrl || payload.next || '').trim();
    pageUrl = next ? new URL(next, checked.url).toString() : '';
  }
  return { items, nextUrl: pageUrl || source.url };
}

async function importSource(source) {
  const start = new Date().toISOString();
  let runId = null;
  const run = db.prepare(`INSERT INTO import_runs(source_id,status,started_at) VALUES(?,?,?)`)
    .run(source.id, 'Иштеп жатат', start);
  runId = run.lastInsertRowid;
  try {
    const checked = validatePartnerUrl(source.url);
    if (!checked.ok) throw new Error(checked.message);
    const pageResult = await fetchPartnerItems(source);
    const items = pageResult.items;
    const systemSeller = db.prepare("SELECT id FROM users WHERE email='catalog-import@bazargo.local'").get();
    if (!systemSeller) throw new Error('Импорт үчүн системалык сатуучу табылган жок.');

    const upsert = db.prepare(`INSERT INTO products (
      seller_id,title,description,price,category,image,stock,city,condition,listing_type,contact_phone,
      attributes,negotiable,status,source_name,source_url,external_id,is_imported,contact_phone_consent,imported_at,last_seen_at
    ) VALUES (
      @seller_id,@title,@description,@price,@category,@image,@stock,@city,@condition,@listing_type,@contact_phone,
      @attributes,@negotiable,@status,@source_name,@source_url,@external_id,1,@contact_phone_consent,@now,@now
    ) ON CONFLICT(source_name,external_id) WHERE is_imported=1 AND external_id<>'' DO UPDATE SET
      title=excluded.title, description=excluded.description, price=excluded.price, category=excluded.category,
      image=excluded.image, stock=excluded.stock, city=excluded.city, condition=excluded.condition,
      listing_type=excluded.listing_type, contact_phone=excluded.contact_phone,
      contact_phone_consent=excluded.contact_phone_consent, attributes=excluded.attributes,
      negotiable=excluded.negotiable, source_url=excluded.source_url, last_seen_at=excluded.last_seen_at,
      status=CASE WHEN products.status IN ('removed','rejected') THEN products.status WHEN products.status='active' THEN 'active' ELSE excluded.status END`);
    const expire = db.prepare(`UPDATE products SET status='expired',last_seen_at=? WHERE source_name=? AND external_id=? AND is_imported=1`);
    let imported = 0;
    let skipped = 0;
    const now = new Date().toISOString();

    const apply = db.transaction(() => {
      for (const item of items) {
        try {
          const rawExternalId = String(item?.id ?? item?.externalId ?? '').trim().slice(0, 180);
          if (!rawExternalId) { skipped += 1; continue; }
          const externalId = `${source.id}:${rawExternalId}`;
          if (item.status === 'removed' || item.status === 'deleted') {
            expire.run(now, source.name, externalId);
            imported += 1;
            continue;
          }
          const title = String(item.title || '').trim().slice(0, 120);
          const category = String(item.category || '').trim();
          const price = Number(item.price);
          if (!title || !CATEGORIES.has(category) || !Number.isFinite(price) || price < 0) { skipped += 1; continue; }
          const listingType = String(item.listingType || 'Товар').slice(0, 40);
          const sourceLink = validatePartnerUrl(item.sourceUrl || item.url || source.url);
          const sourceUrl = sourceLink.ok ? sourceLink.url.toString() : checked.url.toString();
          const phoneConsent = Boolean(source.consent_confirmed && item.contactPhoneConsent === true);
          const phone = phoneConsent ? String(item.contactPhone || '').trim().slice(0, 40) : '';
          const rawAttributes = item.attributes && typeof item.attributes === 'object' && !Array.isArray(item.attributes) ? item.attributes : {};
          const status = source.auto_publish && source.consent_confirmed ? 'active' : 'pending';
          upsert.run({
            seller_id: systemSeller.id,
            title,
            description: String(item.description || '').slice(0, 5000),
            price,
            category,
            image: safeImageUrl(item.imageUrl || item.image || ''),
            stock: Math.max(0, Math.min(100000, Number.parseInt(item.stock ?? 1, 10) || 0)),
            city: String(item.city || 'Бишкек').slice(0, 80),
            condition: String(item.condition || 'Жакшы абалда').slice(0, 50),
            listing_type: listingType,
            contact_phone: phone,
            attributes: JSON.stringify(rawAttributes),
            negotiable: item.negotiable ? 1 : 0,
            status,
            source_name: source.name,
            source_url: sourceUrl,
            external_id: externalId,
            contact_phone_consent: phoneConsent ? 1 : 0,
            now
          });
          imported += 1;
        } catch {
          skipped += 1;
        }
      }
    });
    apply();

    const summary = `${items.length} жарыя текшерилди; ${imported} импорт/жаңыртуу; ${skipped} өткөрүлдү.`;
    db.prepare(`UPDATE import_sources SET last_run_at=?,last_status=?,last_error='',cursor_url=? WHERE id=?`)
      .run(now, 'Ийгиликтүү', pageResult.nextUrl, source.id);
    db.prepare(`UPDATE import_runs SET status=?,fetched_count=?,imported_count=?,skipped_count=?,message=?,finished_at=? WHERE id=?`)
      .run('Ийгиликтүү', items.length, imported, skipped, summary, now, runId);
    return { source: source.name, status: 'Ийгиликтүү', fetched: items.length, imported, skipped, message: summary };
  } catch (error) {
    const finished = new Date().toISOString();
    const message = String(error?.message || 'Импорт катасы').slice(0, 500);
    db.prepare(`UPDATE import_sources SET last_run_at=?,last_status=?,last_error=? WHERE id=?`)
      .run(finished, 'Ката', message, source.id);
    db.prepare(`UPDATE import_runs SET status=?,message=?,finished_at=? WHERE id=?`)
      .run('Ката', message, finished, runId);
    return { source: source.name, status: 'Ката', message };
  }
}

export async function runDueImports(force = false) {
  if (running) return { busy: true, results: [] };
  running = true;
  try {
    const sources = db.prepare('SELECT * FROM import_sources WHERE enabled=1 ORDER BY id').all();
    const results = [];
    for (const source of sources) {
      const last = lastAttempt.get(source.id) || (source.last_run_at ? Date.parse(source.last_run_at) : 0);
      const intervalMs = Math.max(60, Math.min(86400, Number(source.interval_seconds) || 60)) * 1000;
      if (!force && Date.now() - last < intervalMs) continue;
      lastAttempt.set(source.id, Date.now());
      results.push(await importSource(source));
    }
    return { busy: false, results };
  } finally {
    running = false;
  }
}

export function startImportWorker() {
  if (timer) return;
  console.log('BazarGo partner importer started (checks every 10 seconds; source intervals are at least 60 seconds).');
  runDueImports(false).catch((error) => console.error('Importer startup error:', error));
  timer = setInterval(() => {
    runDueImports(false).catch((error) => console.error('Importer loop error:', error));
  }, 10_000);
  timer.unref?.();
}

export function stopImportWorker() {
  if (timer) clearInterval(timer);
  timer = null;
}
