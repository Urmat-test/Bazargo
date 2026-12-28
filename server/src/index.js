import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import db from './db.js';
import { allowedImportHosts, validatePartnerUrl, runDueImports, startImportWorker } from './importer.js';

const app = express();
const PORT = process.env.PORT || 4000;
const SECRET = process.env.JWT_SECRET || 'local-development-secret-change-before-deploy';
if (process.env.NODE_ENV === 'production' && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) {
  throw new Error('Production mode requires JWT_SECRET with at least 32 characters.');
}
const CATEGORIES = [
  { name: 'Телефондор', group: 'Электроника', icon: 'smartphone' },
  { name: 'Компьютерлер', group: 'Электроника', icon: 'laptop' },
  { name: 'Электроника', group: 'Электроника', icon: 'headphones' },
  { name: 'Үй техникасы', group: 'Үй жана жашоо', icon: 'washing-machine' },
  { name: 'Кийим жана бут кийим', group: 'Мода', icon: 'shirt' },
  { name: 'Үй жана эмерек', group: 'Үй жана жашоо', icon: 'sofa' },
  { name: 'Балдар дүйнөсү', group: 'Үй-бүлө', icon: 'baby' },
  { name: 'Спорт жана хобби', group: 'Хобби', icon: 'bike' },
  { name: 'Унаалар', group: 'Унаа', icon: 'car' },
  { name: 'Авто тетиктер', group: 'Унаа', icon: 'wrench' },
  { name: 'Батирлер', group: 'Кыймылсыз мүлк', icon: 'building' },
  { name: 'Үйлөр жана дачалар', group: 'Кыймылсыз мүлк', icon: 'house' },
  { name: 'Жер тилкелери', group: 'Кыймылсыз мүлк', icon: 'map' },
  { name: 'Жумуш', group: 'Кызматтар', icon: 'briefcase' },
  { name: 'Кызматтар', group: 'Кызматтар', icon: 'handshake' },
  { name: 'Билим берүү', group: 'Кызматтар', icon: 'graduation-cap' },
  { name: 'Жаныбарлар', group: 'Башка', icon: 'paw-print' },
  { name: 'Курулуш жана оңдоо', group: 'Үй жана жашоо', icon: 'hammer' },
  { name: 'Бакча жана чарба', group: 'Башка', icon: 'sprout' },
  { name: 'Оюн жана консолдор', group: 'Электроника', icon: 'gamepad-2' },
  { name: 'Аксессуарлар', group: 'Мода', icon: 'watch' }
];
app.use(cors({ origin: process.env.CLIENT_ORIGIN ? process.env.CLIENT_ORIGIN.split(',') : (process.env.NODE_ENV === 'production' ? false : true) }));
app.use(express.json({ limit: '8mb' }));

const sign = (user) => jwt.sign({ id: user.id, name: user.name, email: user.email, role: user.role }, SECRET, { expiresIn: '7d' });
function auth(req, res, next) {
  const header = req.headers.authorization || '';
  try {
    req.user = jwt.verify(header.replace(/^Bearer\s+/i, ''), SECRET);
    next();
  } catch {
    res.status(401).json({ message: 'Кирүү талап кылынат' });
  }
}
function optionalAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  if (header) {
    try { req.user = jwt.verify(header.replace(/^Bearer\s+/i, ''), SECRET); } catch { /* public request */ }
  }
  next();
}
function role(...roles) {
  return (req, res, next) => roles.includes(req.user.role) ? next() : res.status(403).json({ message: 'Бул аракетке уруксат жок' });
}
const publicProduct = (row) => ({
  ...row,
  price: Number(row.price), stock: Number(row.stock), views: Number(row.views || 0),
  negotiable: Boolean(row.negotiable), is_demo: Boolean(row.is_demo),
  is_imported: Boolean(row.is_imported), contact_phone_consent: Boolean(row.contact_phone_consent),
  contact_phone: row.contact_phone_consent ? (row.contact_phone || '') : '',
  attributes: (() => { try { return JSON.parse(row.attributes || '{}'); } catch { return {}; } })()
});
const parseNumber = (value, fallback) => Number.isFinite(Number(value)) ? Number(value) : fallback;

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'BazarGo API' }));
app.get('/api/categories', (_req, res) => res.json(CATEGORIES));

app.post('/api/auth/register', (req, res) => {
  const { name, email, password, role: requestedRole, phone = '', city = 'Бишкек' } = req.body || {};
  const newRole = requestedRole === 'seller' ? 'seller' : 'customer';
  if (!name?.trim() || !email?.trim() || !password || password.length < 8) {
    return res.status(400).json({ message: 'Аты-жөнү, email жана кеминде 8 белгиден турган сырсөз керек' });
  }
  try {
    const info = db.prepare('INSERT INTO users(name,email,password,role,phone,city) VALUES(?,?,?,?,?,?)')
      .run(name.trim(), email.toLowerCase().trim(), bcrypt.hashSync(password, 10), newRole, String(phone).trim(), String(city).trim());
    const user = db.prepare('SELECT id,name,email,role,phone,city FROM users WHERE id=?').get(info.lastInsertRowid);
    res.status(201).json({ token: sign(user), user });
  } catch {
    res.status(409).json({ message: 'Бул email мурда катталган болушу мүмкүн' });
  }
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  const userRecord = db.prepare('SELECT * FROM users WHERE email=?').get(String(email || '').toLowerCase().trim());
  if (!userRecord || !bcrypt.compareSync(password || '', userRecord.password)) return res.status(401).json({ message: 'Email же сырсөз туура эмес' });
  const user = { id: userRecord.id, name: userRecord.name, email: userRecord.email, role: userRecord.role, phone: userRecord.phone || '', city: userRecord.city || 'Бишкек' };
  res.json({ token: sign(user), user });
});
app.get('/api/auth/me', auth, (req, res) => res.json({ user: req.user }));
app.put('/api/auth/profile', auth, (req, res) => {
  const { name, phone, city } = req.body || {};
  if (!name?.trim()) return res.status(400).json({ message: 'Аты-жөнү бош болбошу керек' });
  db.prepare('UPDATE users SET name=?,phone=?,city=? WHERE id=?').run(name.trim(), String(phone || '').trim(), String(city || '').trim(), req.user.id);
  const user = db.prepare('SELECT id,name,email,role,phone,city FROM users WHERE id=?').get(req.user.id);
  res.json({ user });
});

app.get('/api/products', optionalAuth, (req, res) => {
  const { q = '', category = '', city = '', condition = '', type = '', sort = 'newest', featured = '', page = 1, limit = 24, minPrice = '', maxPrice = '' } = req.query;
  const where = ["p.status='active'"];
  const args = [];
  if (q.trim()) {
    where.push('(p.title LIKE ? OR p.description LIKE ? OR p.category LIKE ?)');
    const term = `%${String(q).trim()}%`; args.push(term, term, term);
  }
  if (category && category !== 'Баары') { where.push('p.category=?'); args.push(category); }
  if (city && city !== 'Бардык шаарлар') { where.push('p.city=?'); args.push(city); }
  if (condition) { where.push('p.condition=?'); args.push(condition); }
  if (type) { where.push('p.listing_type=?'); args.push(type); }
  if (minPrice !== '') { where.push('p.price>=?'); args.push(Math.max(0, parseNumber(minPrice, 0))); }
  if (maxPrice !== '') { where.push('p.price<=?'); args.push(Math.max(0, parseNumber(maxPrice, 0))); }
  if (featured === 'true') where.push('p.is_demo=0');
  const orderBy = ({ 'price-asc': 'p.price ASC', 'price-desc': 'p.price DESC', popular: 'p.views DESC, p.created_at DESC', oldest: 'p.created_at ASC', newest: 'p.created_at DESC, p.id DESC' })[sort] || 'p.created_at DESC, p.id DESC';
  const pageNumber = Math.max(1, parseNumber(page, 1));
  const pageSize = Math.max(1, Math.min(60, parseNumber(limit, 24)));
  const base = `FROM products p JOIN users u ON u.id=p.seller_id WHERE ${where.join(' AND ')}`;
  const total = db.prepare(`SELECT COUNT(*) AS n ${base}`).get(...args).n;
  const rows = db.prepare(`SELECT p.*,u.name AS seller_name,u.city AS seller_city ${base} ORDER BY ${orderBy} LIMIT ? OFFSET ?`)
    .all(...args, pageSize, (pageNumber - 1) * pageSize);
  const favoriteIds = req.user ? new Set(db.prepare('SELECT product_id FROM favorites WHERE user_id=?').all(req.user.id).map((x) => x.product_id)) : new Set();
  res.json({ items: rows.map((row) => ({ ...publicProduct(row), is_favorite: favoriteIds.has(row.id) })), total, page: pageNumber, pages: Math.ceil(total / pageSize), limit: pageSize });
});

app.get('/api/products/:id', optionalAuth, (req, res) => {
  db.prepare('UPDATE products SET views=views+1 WHERE id=? AND status=\'active\'').run(req.params.id);
  const product = db.prepare(`SELECT p.*,u.name AS seller_name,u.city AS seller_city
    FROM products p JOIN users u ON u.id=p.seller_id WHERE p.id=? AND p.status='active'`).get(req.params.id);
  if (!product) return res.status(404).json({ message: 'Жарыя табылган жок' });
  const isFavorite = req.user ? Boolean(db.prepare('SELECT 1 FROM favorites WHERE user_id=? AND product_id=?').get(req.user.id, product.id)) : false;
  res.json({ ...publicProduct(product), is_favorite: isFavorite });
});

app.post('/api/products', auth, role('seller', 'admin'), (req, res) => {
  const { title, description = '', price, category, image = '', stock = 1, city = req.user.city || 'Бишкек', condition = 'Жакшы абалда', listing_type = 'Товар', contact_phone = '', contact_phone_consent = false, attributes = {}, negotiable = false } = req.body || {};
  const numericPrice = Number(price);
  if (!title?.trim() || !category?.trim() || !Number.isFinite(numericPrice) || numericPrice <= 0) return res.status(400).json({ message: 'Аталышы, категориясы жана туура баасы керек' });
  if (String(image).length > 7_000_000) return res.status(413).json({ message: 'Сүрөт өтө чоң. Кичирээк сүрөт тандаңыз.' });
  if (contact_phone_consent && !String(contact_phone).trim()) return res.status(400).json({ message: 'Телефонду көрсөтүүгө макул болсоңуз, номерди киргизиңиз.' });
  const info = db.prepare(`INSERT INTO products(seller_id,title,description,price,category,image,stock,city,condition,listing_type,contact_phone,attributes,negotiable,contact_phone_consent)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(req.user.id, title.trim(), String(description).slice(0, 5000), numericPrice, category.trim(), image, Math.max(0, Math.min(100000, parseNumber(stock, 1))), String(city).trim(), String(condition), String(listing_type), String(contact_phone).trim(), JSON.stringify(attributes && typeof attributes === 'object' ? attributes : {}), negotiable ? 1 : 0, contact_phone_consent ? 1 : 0);
  const created = db.prepare('SELECT p.*,u.name seller_name FROM products p JOIN users u ON u.id=p.seller_id WHERE p.id=?').get(info.lastInsertRowid);
  res.status(201).json(publicProduct(created));
});

app.put('/api/products/:id', auth, (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id=?').get(req.params.id);
  if (!product) return res.status(404).json({ message: 'Жарыя табылган жок' });
  if (req.user.role !== 'admin' && product.seller_id !== req.user.id) return res.status(403).json({ message: 'Бул жарыя сизге таандык эмес' });
  const body = req.body || {};
  const updated = {
    title: String(body.title ?? product.title).trim(), description: String(body.description ?? product.description),
    price: parseNumber(body.price, product.price), category: String(body.category ?? product.category),
    image: String(body.image ?? product.image), stock: Math.max(0, parseNumber(body.stock, product.stock)),
    city: String(body.city ?? product.city), condition: String(body.condition ?? product.condition),
    listing_type: String(body.listing_type ?? product.listing_type), contact_phone: String(body.contact_phone ?? product.contact_phone),
    contact_phone_consent: body.contact_phone_consent === undefined ? product.contact_phone_consent : (body.contact_phone_consent ? 1 : 0),
    attributes: JSON.stringify(body.attributes && typeof body.attributes === 'object' ? body.attributes : (() => { try { return JSON.parse(product.attributes || '{}'); } catch { return {}; } })()),
    negotiable: body.negotiable === undefined ? product.negotiable : (body.negotiable ? 1 : 0), status: req.user.role === 'admin' ? String(body.status ?? product.status) : product.status
  };
  if (!updated.title || updated.price <= 0 || updated.image.length > 7_000_000) return res.status(400).json({ message: 'Маалыматтарды текшерип кайра аракет кылыңыз' });
  db.prepare(`UPDATE products SET title=@title,description=@description,price=@price,category=@category,image=@image,stock=@stock,city=@city,condition=@condition,listing_type=@listing_type,contact_phone=@contact_phone,contact_phone_consent=@contact_phone_consent,attributes=@attributes,negotiable=@negotiable,status=@status WHERE id=@id`).run({ ...updated, id: product.id });
  res.json(publicProduct(db.prepare('SELECT * FROM products WHERE id=?').get(product.id)));
});

app.delete('/api/products/:id', auth, (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id=?').get(req.params.id);
  if (!product) return res.status(404).json({ message: 'Жарыя табылган жок' });
  if (req.user.role !== 'admin' && product.seller_id !== req.user.id) return res.status(403).json({ message: 'Бул жарыя сизге таандык эмес' });
  const usedInOrders = db.prepare('SELECT COUNT(*) AS n FROM order_items WHERE product_id=?').get(product.id).n > 0;
  if (usedInOrders) db.prepare("UPDATE products SET status='removed' WHERE id=?").run(product.id);
  else db.prepare('DELETE FROM products WHERE id=?').run(product.id);
  res.json({ ok: true, archived: usedInOrders });
});

app.get('/api/favorites', auth, (req, res) => {
  const rows = db.prepare(`SELECT p.*,u.name seller_name FROM favorites f JOIN products p ON p.id=f.product_id JOIN users u ON u.id=p.seller_id WHERE f.user_id=? AND p.status='active' ORDER BY f.created_at DESC`).all(req.user.id);
  res.json(rows.map((row) => ({ ...publicProduct(row), is_favorite: true })));
});
app.post('/api/favorites/:productId', auth, (req, res) => {
  const product = db.prepare('SELECT id FROM products WHERE id=? AND status=\'active\'').get(req.params.productId);
  if (!product) return res.status(404).json({ message: 'Жарыя табылган жок' });
  db.prepare('INSERT OR IGNORE INTO favorites(user_id,product_id) VALUES(?,?)').run(req.user.id, product.id);
  res.json({ ok: true, favorite: true });
});
app.delete('/api/favorites/:productId', auth, (req, res) => {
  db.prepare('DELETE FROM favorites WHERE user_id=? AND product_id=?').run(req.user.id, req.params.productId);
  res.json({ ok: true, favorite: false });
});

app.post('/api/inquiries', auth, (req, res) => {
  const { product_id, message } = req.body || {};
  const product = db.prepare('SELECT id,seller_id FROM products WHERE id=? AND status=\'active\'').get(product_id);
  if (!product) return res.status(404).json({ message: 'Жарыя табылган жок' });
  if (product.seller_id === req.user.id) return res.status(400).json({ message: 'Өз жарыяңызга билдирүү жөнөтө албайсыз' });
  const text = String(message || '').trim();
  if (text.length < 3 || text.length > 1500) return res.status(400).json({ message: 'Билдирүү 3–1500 белгиден турушу керек' });
  const info = db.prepare('INSERT INTO inquiries(product_id,from_user_id,seller_id,message) VALUES(?,?,?,?)').run(product.id, req.user.id, product.seller_id, text);
  res.status(201).json({ id: info.lastInsertRowid, message: 'Билдирүү жөнөтүлдү' });
});
app.get('/api/inquiries', auth, (req, res) => {
  const rows = req.user.role === 'admin'
    ? db.prepare(`SELECT i.*,p.title product_title,u.name sender_name,u.email sender_email FROM inquiries i JOIN products p ON p.id=i.product_id JOIN users u ON u.id=i.from_user_id ORDER BY i.id DESC`).all()
    : db.prepare(`SELECT i.*,p.title product_title,u.name sender_name,u.email sender_email FROM inquiries i JOIN products p ON p.id=i.product_id JOIN users u ON u.id=i.from_user_id WHERE i.seller_id=? ORDER BY i.id DESC`).all(req.user.id);
  res.json(rows);
});
app.patch('/api/inquiries/:id/read', auth, (req, res) => {
  const inquiry = db.prepare('SELECT * FROM inquiries WHERE id=?').get(req.params.id);
  if (!inquiry) return res.status(404).json({ message: 'Билдирүү табылган жок' });
  if (req.user.role !== 'admin' && inquiry.seller_id !== req.user.id) return res.status(403).json({ message: 'Уруксат жок' });
  db.prepare("UPDATE inquiries SET status='Окулду' WHERE id=?").run(inquiry.id);
  res.json({ ok: true });
});

app.post('/api/orders', auth, (req, res) => {
  const { items, address, phone } = req.body || {};
  if (!Array.isArray(items) || !items.length || !address?.trim() || !phone?.trim()) return res.status(400).json({ message: 'Корзина, дарек жана телефон керек' });
  let total = 0; const lines = [];
  for (const item of items) {
    const product = db.prepare("SELECT * FROM products WHERE id=? AND status='active'").get(item.id);
    const quantity = Math.max(1, Math.min(99, parseNumber(item.quantity, 1)));
    if (!product || product.stock < quantity || !['Товар'].includes(product.listing_type)) return res.status(400).json({ message: `${product?.title || 'Товар'} заказга жеткиликсиз` });
    total += product.price * quantity; lines.push({ product, quantity });
  }
  const create = db.transaction(() => {
    const order = db.prepare('INSERT INTO orders(user_id,total,address,phone) VALUES(?,?,?,?)').run(req.user.id, total, address.trim(), phone.trim());
    for (const { product, quantity } of lines) {
      db.prepare('INSERT INTO order_items(order_id,product_id,title,price,quantity) VALUES(?,?,?,?,?)').run(order.lastInsertRowid, product.id, product.title, product.price, quantity);
      db.prepare('UPDATE products SET stock=stock-? WHERE id=?').run(quantity, product.id);
    }
    return order.lastInsertRowid;
  });
  const id = create();
  res.status(201).json({ id, total, status: 'Жаңы', message: 'Заказыңыз кабыл алынды' });
});
app.get('/api/orders', auth, (req, res) => {
  let rows;
  if (req.user.role === 'admin') rows = db.prepare('SELECT o.*,u.name customer_name,u.email FROM orders o JOIN users u ON u.id=o.user_id ORDER BY o.id DESC').all();
  else if (req.user.role === 'seller') rows = db.prepare('SELECT DISTINCT o.*,u.name customer_name,u.email FROM orders o JOIN users u ON u.id=o.user_id JOIN order_items oi ON oi.order_id=o.id JOIN products p ON p.id=oi.product_id WHERE p.seller_id=? ORDER BY o.id DESC').all(req.user.id);
  else rows = db.prepare('SELECT * FROM orders WHERE user_id=? ORDER BY id DESC').all(req.user.id);
  res.json(rows.map((order) => ({ ...order, items: db.prepare('SELECT * FROM order_items WHERE order_id=?').all(order.id) })));
});
app.patch('/api/orders/:id/status', auth, role('seller', 'admin'), (req, res) => {
  const allowed = ['Жаңы', 'Кабыл алынды', 'Жөнөтүлдү', 'Аяктады', 'Жокко чыгарылды'];
  if (!allowed.includes(req.body.status)) return res.status(400).json({ message: 'Статус туура эмес' });
  const order = db.prepare('SELECT * FROM orders WHERE id=?').get(req.params.id);
  if (!order) return res.status(404).json({ message: 'Заказ табылган жок' });
  if (req.user.role === 'seller') {
    const owns = db.prepare('SELECT COUNT(*) AS n FROM order_items oi JOIN products p ON p.id=oi.product_id WHERE oi.order_id=? AND p.seller_id=?').get(order.id, req.user.id).n;
    if (!owns) return res.status(403).json({ message: 'Бул заказ сизге тиешелүү эмес' });
  }
  db.prepare('UPDATE orders SET status=? WHERE id=?').run(req.body.status, order.id);
  res.json({ ok: true });
});

app.get('/api/admin/stats', auth, role('admin'), (_req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  res.json({
    users: db.prepare('SELECT COUNT(*) n FROM users WHERE is_system=0').get().n,
    usersToday: db.prepare('SELECT COUNT(*) n FROM users WHERE is_system=0 AND date(created_at)=date(?)').get(today).n,
    products: db.prepare("SELECT COUNT(*) n FROM products WHERE status='active'").get().n,
    productsToday: db.prepare("SELECT COUNT(*) n FROM products WHERE date(created_at)=date(?) AND status='active'").get(today).n,
    importedProducts: db.prepare("SELECT COUNT(*) n FROM products WHERE is_imported=1 AND status='active'").get().n,
    pendingProducts: db.prepare("SELECT COUNT(*) n FROM products WHERE status='pending'").get().n,
    orders: db.prepare('SELECT COUNT(*) n FROM orders').get().n,
    revenue: db.prepare("SELECT COALESCE(SUM(total),0) n FROM orders WHERE status!='Жокко чыгарылды'").get().n,
    inquiries: db.prepare('SELECT COUNT(*) n FROM inquiries').get().n,
    categories: db.prepare("SELECT COUNT(DISTINCT category) n FROM products WHERE status='active'").get().n
  });
});

// Anonymous, privacy-minimised usage analytics: no IP address, name, email or raw session ID is stored.
app.post('/api/analytics/events', optionalAuth, (req, res) => {
  const { sessionId, eventType, path: pagePath = '/', productId = null } = req.body || {};
  const allowedTypes = new Set(['page_view', 'search', 'contact_click', 'ad_impression', 'ad_click', 'signup', 'listing_created']);
  if (typeof sessionId !== 'string' || sessionId.length < 16 || sessionId.length > 100 || !allowedTypes.has(eventType)) {
    return res.status(400).json({ message: 'Аналитика окуясынын форматы туура эмес.' });
  }
  const safePath = String(pagePath).slice(0, 240);
  const id = Number(productId);
  const hash = createHash('sha256').update(sessionId).digest('hex');
  const userId = req.user?.id || null;
  const recent = db.prepare(`SELECT id FROM analytics_events WHERE session_hash=? AND event_type=? AND created_at>=datetime('now','-1 seconds') LIMIT 1`).get(hash, eventType);
  if (recent) return res.status(202).json({ ok: true, deduplicated: true });
  db.prepare('INSERT INTO analytics_events(event_type,path,session_hash,user_id,product_id) VALUES(?,?,?,?,?)')
    .run(eventType, safePath, hash, userId, Number.isInteger(id) && id > 0 ? id : null);
  res.status(202).json({ ok: true });
});

app.get('/api/admin/analytics', auth, role('admin'), (_req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const scalar = (sql, ...args) => db.prepare(sql).get(...args).n || 0;
  const daily = db.prepare(`SELECT date(created_at) day,
    SUM(CASE WHEN event_type='page_view' THEN 1 ELSE 0 END) page_views,
    COUNT(DISTINCT session_hash) visitors
    FROM analytics_events WHERE created_at >= datetime('now','-13 days')
    GROUP BY date(created_at) ORDER BY day`).all();
  const topCategories = db.prepare(`SELECT category,COUNT(*) listings FROM products
    WHERE status='active' GROUP BY category ORDER BY listings DESC LIMIT 8`).all();
  const topProducts = db.prepare(`SELECT id,title,views,category FROM products
    WHERE status='active' ORDER BY views DESC LIMIT 8`).all();
  res.json({
    pageViewsToday: scalar("SELECT COUNT(*) n FROM analytics_events WHERE event_type='page_view' AND date(created_at)=date(?)", today),
    visitorsToday: scalar("SELECT COUNT(DISTINCT session_hash) n FROM analytics_events WHERE date(created_at)=date(?)", today),
    onlineNow: scalar("SELECT COUNT(DISTINCT session_hash) n FROM analytics_events WHERE created_at>=datetime('now','-5 minutes')"),
    contactClicksToday: scalar("SELECT COUNT(*) n FROM analytics_events WHERE event_type='contact_click' AND date(created_at)=date(?)", today),
    adImpressionsToday: scalar("SELECT COUNT(*) n FROM analytics_events WHERE event_type='ad_impression' AND date(created_at)=date(?)", today),
    adClicksToday: scalar("SELECT COUNT(*) n FROM analytics_events WHERE event_type='ad_click' AND date(created_at)=date(?)", today),
    daily, topCategories, topProducts
  });
});

app.get('/api/admin/pending-listings', auth, role('admin'), (_req, res) => {
  const rows = db.prepare(`SELECT p.*,u.name seller_name FROM products p JOIN users u ON u.id=p.seller_id WHERE p.status='pending' ORDER BY p.id DESC LIMIT 500`).all();
  res.json(rows.map(publicProduct));
});
app.patch('/api/admin/listings/:id/status', auth, role('admin'), (req, res) => {
  const status = String(req.body.status || '');
  if (!['active', 'rejected', 'removed'].includes(status)) return res.status(400).json({ message: 'Статус туура эмес.' });
  const info = db.prepare('UPDATE products SET status=? WHERE id=?').run(status, req.params.id);
  if (!info.changes) return res.status(404).json({ message: 'Жарыя табылган жок.' });
  res.json({ ok: true });
});

app.get('/api/admin/users', auth, role('admin'), (_req, res) => {
  res.json(db.prepare(`SELECT id,name,email,role,city,created_at FROM users WHERE is_system=0 ORDER BY id DESC LIMIT 500`).all());
});

app.get('/api/admin/import/status', auth, role('admin'), (_req, res) => {
  const sources = db.prepare(`SELECT id,name,url,enabled,interval_seconds,auto_publish,consent_confirmed,last_run_at,last_status,last_error,created_at FROM import_sources ORDER BY id DESC`).all();
  const runs = db.prepare(`SELECT r.*,s.name source_name FROM import_runs r LEFT JOIN import_sources s ON s.id=r.source_id ORDER BY r.id DESC LIMIT 30`).all();
  res.json({ allowedHosts: [...allowedImportHosts()], sources, runs,
    importedProducts: db.prepare('SELECT COUNT(*) n FROM products WHERE is_imported=1').get().n,
    pendingProducts: db.prepare("SELECT COUNT(*) n FROM products WHERE is_imported=1 AND status='pending'").get().n });
});

app.post('/api/admin/import/sources', auth, role('admin'), (req, res) => {
  const { name, url, intervalSeconds = 60, autoPublish = false, consentConfirmed = false } = req.body || {};
  const cleanName = String(name || '').trim().slice(0, 100);
  const checked = validatePartnerUrl(url);
  if (!cleanName || !checked.ok) return res.status(400).json({ message: cleanName ? checked.message : 'Булактын аталышы керек.' });
  if (!consentConfirmed) return res.status(400).json({ message: 'Бул булактан маалымат алууга укугуңуз жана сатуучулардын маалыматын колдонууга уруксат бар экенин ырастоо керек.' });
  const interval = Math.max(60, Math.min(86400, Number.parseInt(intervalSeconds, 10) || 60));
  try {
    const info = db.prepare(`INSERT INTO import_sources(name,url,interval_seconds,auto_publish,consent_confirmed)
      VALUES(?,?,?,?,1)`).run(cleanName, checked.url.toString(), interval, autoPublish ? 1 : 0);
    res.status(201).json(db.prepare('SELECT * FROM import_sources WHERE id=?').get(info.lastInsertRowid));
  } catch { res.status(409).json({ message: 'Бул маалымат булагы мурда кошулган болушу мүмкүн.' }); }
});

app.patch('/api/admin/import/sources/:id', auth, role('admin'), (req, res) => {
  const source = db.prepare('SELECT * FROM import_sources WHERE id=?').get(req.params.id);
  if (!source) return res.status(404).json({ message: 'Булак табылган жок.' });
  const enabled = req.body.enabled === undefined ? source.enabled : (req.body.enabled ? 1 : 0);
  const autoPublish = req.body.autoPublish === undefined ? source.auto_publish : (req.body.autoPublish ? 1 : 0);
  if (autoPublish && !source.consent_confirmed) return res.status(400).json({ message: 'Автоматтык жарыялоо үчүн уруксат ырасталышы керек.' });
  db.prepare('UPDATE import_sources SET enabled=?,auto_publish=? WHERE id=?').run(enabled, autoPublish, source.id);
  res.json({ ok: true });
});

app.delete('/api/admin/import/sources/:id', auth, role('admin'), (req, res) => {
  db.prepare('DELETE FROM import_sources WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

app.post('/api/admin/import/run', auth, role('admin'), async (_req, res) => {
  const result = await runDueImports(true);
  res.json(result);
});

app.get('/api/ads', (_req, res) => {
  const ads = db.prepare(`SELECT id,title,image_url,target_url,placement FROM ads
    WHERE status='active' AND (starts_at='' OR starts_at<=datetime('now'))
      AND (ends_at='' OR ends_at>=datetime('now')) ORDER BY id DESC LIMIT 12`).all();
  res.json(ads);
});
app.post('/api/ads/:id/event', (req, res) => {
  const { eventType } = req.body || {};
  const column = eventType === 'impression' ? 'impressions' : eventType === 'click' ? 'clicks' : null;
  if (!column) return res.status(400).json({ message: 'Окуянын түрү туура эмес.' });
  db.prepare(`UPDATE ads SET ${column}=${column}+1 WHERE id=? AND status='active'`).run(req.params.id);
  res.status(202).json({ ok: true });
});
app.get('/api/admin/ads', auth, role('admin'), (_req, res) => {
  res.json(db.prepare('SELECT * FROM ads ORDER BY id DESC').all());
});
app.post('/api/admin/ads', auth, role('admin'), (req, res) => {
  const { title, imageUrl, targetUrl, placement = 'home', status = 'draft', startsAt = '', endsAt = '' } = req.body || {};
  const image = validatePartnerUrl(imageUrl);
  let target;
  try { target = new URL(String(targetUrl || '')); } catch { target = null; }
  if (!String(title || '').trim() || !image.ok || !target || target.protocol !== 'https:') {
    return res.status(400).json({ message: 'Жарнаманын аталышы, HTTPS сүрөтү жана туура шилтемеси керек. Сүрөт домени уруксат тизмесинде болушу зарыл.' });
  }
  const validPlacements = new Set(['home', 'catalog']);
  if (!validPlacements.has(placement) || !['draft', 'active', 'paused'].includes(status)) return res.status(400).json({ message: 'Жарнаманын жайгашуусу же статусу туура эмес.' });
  const info = db.prepare(`INSERT INTO ads(title,image_url,target_url,placement,status,starts_at,ends_at)
    VALUES(?,?,?,?,?,?,?)`).run(String(title).trim().slice(0,120), image.url.toString(), target.toString(), placement, status, startsAt, endsAt);
  res.status(201).json(db.prepare('SELECT * FROM ads WHERE id=?').get(info.lastInsertRowid));
});
app.patch('/api/admin/ads/:id', auth, role('admin'), (req, res) => {
  const ad = db.prepare('SELECT * FROM ads WHERE id=?').get(req.params.id);
  if (!ad) return res.status(404).json({ message: 'Жарнама табылган жок.' });
  const status = req.body.status || ad.status;
  if (!['draft', 'active', 'paused'].includes(status)) return res.status(400).json({ message: 'Статус туура эмес.' });
  db.prepare('UPDATE ads SET status=? WHERE id=?').run(status, ad.id);
  res.json({ ok: true });
});
app.delete('/api/admin/ads/:id', auth, role('admin'), (req, res) => {
  db.prepare('DELETE FROM ads WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});


app.get('/api/admin/listings', auth, role('admin'), (_req, res) => {
  res.json(db.prepare(`SELECT p.*,u.name seller_name,u.email seller_email FROM products p JOIN users u ON u.id=p.seller_id ORDER BY p.id DESC`).all().map(publicProduct));
});

const dirname = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(dirname, '../../client/dist');
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(dist));
  app.get('*', (req, res, next) => req.path.startsWith('/api/') ? next() : res.sendFile(path.join(dist, 'index.html')));
}
app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ message: 'Серверде ката кетти. Кайра аракет кылыңыз.' });
});
app.listen(PORT, () => {
  console.log(`BazarGo API http://localhost:${PORT}`);
  startImportWorker();
});
