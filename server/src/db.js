import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(here, '../data');
fs.mkdirSync(dataDir, { recursive: true });
const db = new Database(path.join(dataDir, 'bazargo.sqlite'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'customer',
    phone TEXT DEFAULT '',
    city TEXT DEFAULT 'Бишкек',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    seller_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT DEFAULT '',
    price REAL NOT NULL,
    category TEXT NOT NULL,
    image TEXT DEFAULT '',
    stock INTEGER DEFAULT 1,
    city TEXT DEFAULT 'Бишкек',
    condition TEXT DEFAULT 'Жакшы абалда',
    listing_type TEXT DEFAULT 'Товар',
    contact_phone TEXT DEFAULT '',
    attributes TEXT DEFAULT '{}',
    negotiable INTEGER DEFAULT 0,
    views INTEGER DEFAULT 0,
    status TEXT DEFAULT 'active',
    is_demo INTEGER DEFAULT 0,
    source_name TEXT DEFAULT '',
    source_url TEXT DEFAULT '',
    external_id TEXT DEFAULT '',
    is_imported INTEGER DEFAULT 0,
    contact_phone_consent INTEGER DEFAULT 0,
    imported_at TEXT DEFAULT '',
    last_seen_at TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(seller_id) REFERENCES users(id)
  );
  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    total REAL NOT NULL,
    status TEXT DEFAULT 'Жаңы',
    address TEXT NOT NULL,
    phone TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );
  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    price REAL NOT NULL,
    quantity INTEGER NOT NULL,
    FOREIGN KEY(order_id) REFERENCES orders(id)
  );
  CREATE TABLE IF NOT EXISTS favorites (
    user_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(user_id, product_id),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS inquiries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    from_user_id INTEGER NOT NULL,
    seller_id INTEGER NOT NULL,
    message TEXT NOT NULL,
    status TEXT DEFAULT 'Жаңы',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(product_id) REFERENCES products(id),
    FOREIGN KEY(from_user_id) REFERENCES users(id),
    FOREIGN KEY(seller_id) REFERENCES users(id)
  );
  CREATE TABLE IF NOT EXISTS analytics_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_type TEXT NOT NULL,
    path TEXT NOT NULL DEFAULT '/',
    session_hash TEXT NOT NULL,
    user_id INTEGER,
    product_id INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE SET NULL
  );
  CREATE TABLE IF NOT EXISTS import_sources (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    url TEXT NOT NULL UNIQUE,
    cursor_url TEXT DEFAULT '',
    enabled INTEGER DEFAULT 1,
    interval_seconds INTEGER DEFAULT 60,
    auto_publish INTEGER DEFAULT 0,
    consent_confirmed INTEGER DEFAULT 0,
    last_run_at TEXT DEFAULT '',
    last_status TEXT DEFAULT 'Күтүүдө',
    last_error TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS import_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_id INTEGER,
    status TEXT NOT NULL,
    fetched_count INTEGER DEFAULT 0,
    imported_count INTEGER DEFAULT 0,
    skipped_count INTEGER DEFAULT 0,
    message TEXT DEFAULT '',
    started_at TEXT DEFAULT CURRENT_TIMESTAMP,
    finished_at TEXT DEFAULT '',
    FOREIGN KEY(source_id) REFERENCES import_sources(id) ON DELETE SET NULL
  );
  CREATE TABLE IF NOT EXISTS ads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    image_url TEXT NOT NULL,
    target_url TEXT NOT NULL,
    placement TEXT DEFAULT 'home',
    status TEXT DEFAULT 'draft',
    starts_at TEXT DEFAULT '',
    ends_at TEXT DEFAULT '',
    impressions INTEGER DEFAULT 0,
    clicks INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
`);

// Safe, additive migrations for databases created by an earlier BazarGo version.
function addColumnIfMissing(table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all().map((row) => row.name);
  if (!columns.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}
addColumnIfMissing('users', 'phone', "TEXT DEFAULT ''");
addColumnIfMissing('users', 'city', "TEXT DEFAULT 'Бишкек'");
addColumnIfMissing('products', 'city', "TEXT DEFAULT 'Бишкек'");
addColumnIfMissing('products', 'condition', "TEXT DEFAULT 'Жакшы абалда'");
addColumnIfMissing('products', 'listing_type', "TEXT DEFAULT 'Товар'");
addColumnIfMissing('products', 'contact_phone', "TEXT DEFAULT ''");
addColumnIfMissing('products', 'attributes', "TEXT DEFAULT '{}'");
addColumnIfMissing('products', 'negotiable', 'INTEGER DEFAULT 0');
addColumnIfMissing('products', 'views', 'INTEGER DEFAULT 0');
addColumnIfMissing('products', 'status', "TEXT DEFAULT 'active'");
addColumnIfMissing('products', 'is_demo', 'INTEGER DEFAULT 0');
addColumnIfMissing('products', 'source_name', "TEXT DEFAULT ''");
addColumnIfMissing('products', 'source_url', "TEXT DEFAULT ''");
addColumnIfMissing('products', 'external_id', "TEXT DEFAULT ''");
addColumnIfMissing('products', 'is_imported', 'INTEGER DEFAULT 0');
addColumnIfMissing('products', 'contact_phone_consent', 'INTEGER DEFAULT 0');
addColumnIfMissing('products', 'imported_at', "TEXT DEFAULT ''");
addColumnIfMissing('products', 'last_seen_at', "TEXT DEFAULT ''");
addColumnIfMissing('users', 'is_system', 'INTEGER DEFAULT 0');
addColumnIfMissing('import_sources', 'cursor_url', "TEXT DEFAULT ''");

db.exec(`
  CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
  CREATE INDEX IF NOT EXISTS idx_products_city ON products(city);
  CREATE INDEX IF NOT EXISTS idx_products_created ON products(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_products_price ON products(price);
  CREATE INDEX IF NOT EXISTS idx_inquiries_seller ON inquiries(seller_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_analytics_created ON analytics_events(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_analytics_event ON analytics_events(event_type, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_import_runs_source ON import_runs(source_id, started_at DESC);
  CREATE INDEX IF NOT EXISTS idx_products_source_external ON products(source_name, external_id);
  CREATE UNIQUE INDEX IF NOT EXISTS idx_products_import_unique ON products(source_name, external_id) WHERE is_imported=1 AND external_id<>'';
`);

const userCount = db.prepare('SELECT COUNT(*) AS n FROM users WHERE is_system=0').get().n;
if (!userCount) {
  const hash = bcrypt.hashSync('demo1234', 10);
  const insert = db.prepare('INSERT INTO users(name,email,password,role,phone,city) VALUES(?,?,?,?,?,?)');
  insert.run('BazarGo Admin', 'admin@bazargo.kg', hash, 'admin', '+996700000001', 'Бишкек');
  insert.run('BazarGo Seller', 'seller@bazargo.kg', hash, 'seller', '+996700000002', 'Бишкек');
  insert.run('BazarGo Customer', 'user@bazargo.kg', hash, 'customer', '+996700000003', 'Бишкек');
}

// Hidden system seller owns partner-feed listings; it cannot log in and is excluded from user analytics.
const systemSeller = db.prepare("SELECT id FROM users WHERE email='catalog-import@bazargo.local'").get();
if (!systemSeller) {
  const hiddenPassword = bcrypt.hashSync(`disabled-${Date.now()}-${Math.random()}`, 10);
  db.prepare('INSERT INTO users(name,email,password,role,phone,city,is_system) VALUES(?,?,?,?,?,?,1)')
    .run('BazarGo өнөктөш каталогу', 'catalog-import@bazargo.local', hiddenPassword, 'seller', '', 'Бишкек');
}

// Mark the original starter catalogue rows as demo content when upgrading an older database.
db.prepare(`UPDATE products SET is_demo=1 WHERE title IN ('Классикалык кроссовка','Зымсыз наушник','Минималисттик саат','Кофе чөйчөгү','Аркасы бар рюкзак','Үстөл чырагы','Спорт бөтөлкөсү','Күн көз айнеги')`).run();

// Sample listings make a fresh installation useful for exploring the marketplace.
// These are clearly labelled as demo listings in the interface, not live seller offers.
const seller = db.prepare("SELECT id FROM users WHERE role='seller' AND is_system=0 ORDER BY id LIMIT 1").get();
if (seller) {
  const samples = [
    ['iPhone 13 Pro, 256 GB', 'Абалы жакшы, Face ID иштейт. Комплектинде кабель бар.', 42500, 'Телефондор', 'https://images.unsplash.com/photo-1592750475338-74b7b21085ab?w=1000', 'Бишкек', 'Колдонулган', 'Товар', 1],
    ['Samsung Galaxy A55', 'Күнүмдүк колдонууга ылайыктуу смартфон.', 28900, 'Телефондор', 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=1000', 'Ош', 'Жаңы', 'Товар', 1],
    ['MacBook Air M2', 'Окуу жана жумуш үчүн. Батареясы жакшы абалда.', 78500, 'Компьютерлер', 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=1000', 'Бишкек', 'Колдонулган', 'Товар', 1],
    ['Sony зымсыз наушниги', 'Таза үн, ыңгайлуу жана жеңил.', 8900, 'Электроника', 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=1000', 'Бишкек', 'Жаңы', 'Товар', 1],
    ['Эркектер үчүн кроссовка', 'Күнүмдүк кийүүгө ыңгайлуу.', 3900, 'Кийим жана бут кийим', 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=1000', 'Ош', 'Жаңы', 'Товар', 1],
    ['Аялдар сумкасы', 'Классикалык дизайн, күнүмдүк колдонууга.', 2800, 'Кийим жана бут кийим', 'https://images.unsplash.com/photo-1584917865442-de89df76afd3?w=1000', 'Бишкек', 'Жаңы', 'Товар', 1],
    ['Жумшак диван', 'Үч орундуу, таза сакталган.', 18500, 'Үй жана эмерек', 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=1000', 'Бишкек', 'Колдонулган', 'Товар', 1],
    ['Ашкана үстөлү жана 4 отургуч', 'Үйгө же кеңсеге ылайыктуу комплект.', 22000, 'Үй жана эмерек', 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?w=1000', 'Кара-Балта', 'Жакшы абалда', 'Товар', 1],
    ['Балдар коляскасы', 'Бүктөлөт, жеңил жана таза.', 6500, 'Балдар дүйнөсү', 'https://images.unsplash.com/photo-1591348278863-a8fb3887e2aa?w=1000', 'Бишкек', 'Колдонулган', 'Товар', 1],
    ['Тоолук велосипед', '21 ылдамдык, сейилдөөгө жана спортко.', 12500, 'Спорт жана хобби', 'https://images.unsplash.com/photo-1485965120184-e220f721d03e?w=1000', 'Ош', 'Жакшы абалда', 'Товар', 1],
    ['Toyota Camry 70', 'Жакшы абалда, документтери жайында. Кошумча маалымат телефон аркылуу.', 2180000, 'Унаалар', 'https://images.unsplash.com/photo-1621007947382-bb3c3994e3fb?w=1000', 'Бишкек', 'Колдонулган', 'Унаа', 1],
    ['Honda Fit', 'Шаар ичинде үнөмдүү унаа.', 780000, 'Унаалар', 'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?w=1000', 'Ош', 'Колдонулган', 'Унаа', 1],
    ['Кышкы дөңгөлөк 4 даана', 'Жакшы протектор, комплект.', 16000, 'Авто тетиктер', 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=1000', 'Бишкек', 'Колдонулган', 'Товар', 1],
    ['1 бөлмөлүү батир', 'Узак мөөнөткө ижарага. Шарттары телефон аркылуу.', 26000, 'Батирлер', 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=1000', 'Бишкек', 'Жакшы абалда', 'Ижара', 1],
    ['Жеке үй сатылат', 'Үй-бүлөгө ылайыктуу, короосу бар.', 7850000, 'Үйлөр жана дачалар', 'https://images.unsplash.com/photo-1568605114967-8130f3a36994?w=1000', 'Кант', 'Жакшы абалда', 'Кыймылсыз мүлк', 1],
    ['Жер тилкеси', 'Курулушка ылайыктуу жер тилкеси.', 1450000, 'Жер тилкелери', 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=1000', 'Чүй', 'Жакшы абалда', 'Кыймылсыз мүлк', 1],
    ['Англис тили сабагы', 'Башталгыч жана орто деңгээл. Онлайн жана офлайн.', 700, 'Билим берүү', 'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=1000', 'Бишкек', 'Жаңы', 'Кызмат', 1],
    ['Үй тазалоо кызматы', 'Квартира жана кеңсе тазалоо. Баа аянтына жараша.', 1500, 'Кызматтар', 'https://images.unsplash.com/photo-1581578731548-c64695cc6952?w=1000', 'Бишкек', 'Жаңы', 'Кызмат', 1],
    ['Frontend developer керек', 'HTML, CSS, JavaScript билген junior адиске вакансия.', 45000, 'Жумуш', 'https://images.unsplash.com/photo-1498050108023-c5249f4df085?w=1000', 'Бишкек', 'Жаңы', 'Жумуш', 1],
    ['Күчүк, лабрадор', 'Үй шартында чоңойгон. Кошумча маалымат үчүн байланышыңыз.', 12000, 'Жаныбарлар', 'https://images.unsplash.com/photo-1552053831-71594a27632d?w=1000', 'Ош', 'Жакшы абалда', 'Жаныбар', 1],
    ['Кофе машинасы', 'Үйдө кофе даярдоого. Абалы жакшы.', 7500, 'Үй техникасы', 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=1000', 'Бишкек', 'Колдонулган', 'Товар', 1],
    ['PlayStation 5', 'Консол, бир джойстик менен.', 48000, 'Оюн жана консолдор', 'https://images.unsplash.com/photo-1606813907291-d86efa9b94db?w=1000', 'Бишкек', 'Жакшы абалда', 'Товар', 1],
    ['Курулуш инструменттери', 'Үй оңдоо иштерине керектүү комплект.', 9800, 'Курулуш жана оңдоо', 'https://images.unsplash.com/photo-1504148455328-c376907d081c?w=1000', 'Токмок', 'Жакшы абалда', 'Товар', 1],
    ['Көчөт жана бакча шаймандары', 'Бакча иштери үчүн шаймандар.', 1200, 'Бакча жана чарба', 'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=1000', 'Каракол', 'Жаңы', 'Товар', 1],
    ['Фото жана видео тартуу', 'Иш-чаралар жана жеке съёмка. Портфолио бар.', 5000, 'Кызматтар', 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=1000', 'Бишкек', 'Жаңы', 'Кызмат', 1],
    ['Жаңы курулуштагы 2 бөлмөлүү батир', 'Сатылат. Планировка жана кошумча маалымат телефон аркылуу.', 6900000, 'Батирлер', 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=1000', 'Бишкек', 'Жаңы', 'Кыймылсыз мүлк', 1],
    ['Электр самокат', 'Шаар ичинде жүрүүгө ыңгайлуу.', 19500, 'Спорт жана хобби', 'https://images.unsplash.com/photo-1604868189265-219ba7c7c8f1?w=1000', 'Бишкек', 'Жакшы абалда', 'Товар', 1],
    ['Кир жуугуч машина', 'Автомат, иштөө абалы жакшы.', 17500, 'Үй техникасы', 'https://images.unsplash.com/photo-1626806787461-102c1bfaaea1?w=1000', 'Ош', 'Колдонулган', 'Товар', 1],
    ['Ноутбук үчүн стол', 'Компакттуу, үйдө окууга жана иштөөгө.', 4200, 'Үй жана эмерек', 'https://images.unsplash.com/photo-1497366754035-f200968a6e72?w=1000', 'Бишкек', 'Жаңы', 'Товар', 1],
    ['Кассир / сатуучу керек', 'Толук жумуш күнү. Тажрыйба артыкчылык болот.', 30000, 'Жумуш', 'https://images.unsplash.com/photo-1521737711867-e3b97375f902?w=1000', 'Ош', 'Жаңы', 'Жумуш', 1],
    ['Минималисттик кол саат', 'Классикалык аксессуар, абалы жакшы.', 5200, 'Аксессуарлар', 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=1000', 'Бишкек', 'Жаңы', 'Товар', 1]
  ];
  const exists = db.prepare('SELECT id FROM products WHERE title=? LIMIT 1');
  const insert = db.prepare(`INSERT INTO products
    (seller_id,title,description,price,category,image,stock,city,condition,listing_type,contact_phone,negotiable,is_demo,status)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,1,1,'active')`);
  const seed = db.transaction(() => {
    for (const [title, description, price, category, image, city, condition, type, stock] of samples) {
      if (!exists.get(title)) insert.run(seller.id, title, description, price, category, image, stock, city, condition, type, '+996700000002');
    }
  });
  seed();
}

export default db;
