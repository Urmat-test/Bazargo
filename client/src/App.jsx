import React, { useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  Search, ShoppingBag, UserRound, X, ArrowUpRight, Heart, SlidersHorizontal,
  Plus, Minus, Trash2, Package, LayoutDashboard, LogOut, Store, ShieldCheck, Check,
  ChevronRight, Truck, Star, MapPin, Clock3, Grid2X2, MessageCircle, Phone,
  Upload, Pencil, Eye, BadgeCheck, Filter, ArrowLeft, ArrowRight, Send,
  Building2, CarFront, Smartphone, Sofa, Shirt, BriefcaseBusiness, PawPrint,
  Bike, Wrench, GraduationCap, Headphones, House, Map, Sparkles, Menu as MenuIcon
} from 'lucide-react';
import { api } from './api';
import AdminSuite from './AdminSuite';
import { trackEvent } from './analytics';
import { addToCart, removeFromCart, changeQty, clearCart, setAuth, logout } from './app/store';

const CATEGORIES = [
  { name: 'Телефондор', icon: Smartphone, group: 'Электроника' },
  { name: 'Компьютерлер', icon: LayoutDashboard, group: 'Электроника' },
  { name: 'Электроника', icon: Headphones, group: 'Электроника' },
  { name: 'Үй техникасы', icon: SlidersHorizontal, group: 'Үй жана жашоо' },
  { name: 'Кийим жана бут кийим', icon: Shirt, group: 'Мода' },
  { name: 'Үй жана эмерек', icon: Sofa, group: 'Үй жана жашоо' },
  { name: 'Балдар дүйнөсү', icon: Star, group: 'Үй-бүлө' },
  { name: 'Спорт жана хобби', icon: Bike, group: 'Хобби' },
  { name: 'Унаалар', icon: CarFront, group: 'Унаа' },
  { name: 'Авто тетиктер', icon: Wrench, group: 'Унаа' },
  { name: 'Батирлер', icon: Building2, group: 'Кыймылсыз мүлк' },
  { name: 'Үйлөр жана дачалар', icon: House, group: 'Кыймылсыз мүлк' },
  { name: 'Жер тилкелери', icon: Map, group: 'Кыймылсыз мүлк' },
  { name: 'Жумуш', icon: BriefcaseBusiness, group: 'Кызматтар' },
  { name: 'Кызматтар', icon: BadgeCheck, group: 'Кызматтар' },
  { name: 'Билим берүү', icon: GraduationCap, group: 'Кызматтар' },
  { name: 'Жаныбарлар', icon: PawPrint, group: 'Башка' },
  { name: 'Курулуш жана оңдоо', icon: Wrench, group: 'Үй жана жашоо' },
  { name: 'Бакча жана чарба', icon: Sparkles, group: 'Башка' },
  { name: 'Оюн жана консолдор', icon: ShoppingBag, group: 'Электроника' },
  { name: 'Аксессуарлар', icon: Star, group: 'Мода' }
];
const CITIES = ['Бишкек', 'Ош', 'Жалал-Абад', 'Каракол', 'Токмок', 'Кант', 'Кара-Балта', 'Нарын', 'Талас', 'Баткен', 'Чүй'];
const money = (value) => `${new Intl.NumberFormat('ky-KG').format(Number(value) || 0)} сом`;
const dateLabel = (value) => value ? new Date(value.replace(' ', 'T') + (value.includes('Z') ? '' : 'Z')).toLocaleDateString('ky-KG', { day: 'numeric', month: 'short' }) : 'Жаңы';

const imageFallback = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=900';

function AnalyticsTracker() {
  const location = useLocation();
  useEffect(() => {
    const productMatch = location.pathname.match(/^\/products\/(\d+)$/);
    trackEvent('page_view', location.pathname, productMatch ? Number(productMatch[1]) : null);
    if (location.pathname === '/products' && new URLSearchParams(location.search).has('q')) {
      trackEvent('search', '/products');
    }
  }, [location.pathname, location.search]);
  return null;
}

function SponsoredAds({ placement = 'home' }) {
  const [ads, setAds] = useState([]);
  useEffect(() => { api('/ads').then((items) => setAds(items.filter((ad) => ad.placement === placement))).catch(() => setAds([])); }, [placement]);
  useEffect(() => {
    ads.forEach((ad) => {
      const key = `bazargo-ad-seen-${ad.id}`;
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, '1');
        api(`/ads/${ad.id}/event`, { method: 'POST', body: JSON.stringify({ eventType: 'impression' }) }).catch(() => {});
        trackEvent('ad_impression', window.location.pathname);
      }
    });
  }, [ads]);
  if (!ads.length) return null;
  return <section className="container sponsored-ads" aria-label="Демөөрчүлүк жарнамалар">{ads.map((ad) => <a key={ad.id} href={ad.target_url} target="_blank" rel="noopener noreferrer" onClick={() => { api(`/ads/${ad.id}/event`, { method: 'POST', body: JSON.stringify({ eventType: 'click' }) }).catch(() => {}); trackEvent('ad_click', window.location.pathname); }}><img src={ad.image_url} alt={ad.title}/><span><small>ЖАРНАМА</small><b>{ad.title}</b><ExternalLinkPlaceholder/></span></a>)}</section>;
}

function ExternalLinkPlaceholder() { return <ArrowUpRight size={16}/>; }
const ATTRIBUTE_FIELDS = {
  'Унаалар': [['brand', 'Маркасы'], ['model', 'Модели'], ['year', 'Жылы'], ['mileage', 'Жүрүшү (км)'], ['fuel', 'Күйүүчү май'], ['transmission', 'КПП']],
  'Батирлер': [['rooms', 'Бөлмөлөр'], ['area', 'Аянты (м²)'], ['floor', 'Кабаты'], ['house_type', 'Үйдүн түрү']],
  'Үйлөр жана дачалар': [['rooms', 'Бөлмөлөр'], ['area', 'Аянты (м²)'], ['house_type', 'Үйдүн түрү']],
  'Жер тилкелери': [['area', 'Аянты (сотых)'], ['purpose', 'Максаты']],
  'Жумуш': [['employment', 'Иш форматы'], ['schedule', 'График'], ['experience', 'Тажрыйба'], ['education', 'Билим деңгээли']],
  'Кызматтар': [['experience', 'Тажрыйба'], ['service_area', 'Кызмат аймагы']],
  'Билим берүү': [['experience', 'Тажрыйба'], ['education', 'Окутуу форматы']],
  'Телефондор': [['brand', 'Бренд'], ['model', 'Модель'], ['memory', 'Эс тутуму']],
  'Компьютерлер': [['brand', 'Бренд'], ['model', 'Модель'], ['memory', 'Эс тутуму']],
  'Кийим жана бут кийим': [['brand', 'Бренд'], ['size', 'Өлчөмү'], ['material', 'Материалы']]
};
const ATTRIBUTE_LABELS = Object.fromEntries(Object.values(ATTRIBUTE_FIELDS).flat().map(([key, label]) => [key, label]));

function ProductImage({ src, alt, className = '' }) {
  return <img className={className} src={src || imageFallback} alt={alt || 'BazarGo жарыясы'} loading="lazy" onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = imageFallback; }} />;
}

function Header() {
  const cart = useSelector((state) => state.cart);
  const user = useSelector((state) => state.auth.user);
  const [query, setQuery] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  useEffect(() => setMobileOpen(false), [location.pathname]);
  const submit = (event) => { event.preventDefault(); navigate(`/products?q=${encodeURIComponent(query.trim())}`); };
  const accountPath = !user ? '/login' : user.role === 'admin' ? '/admin' : user.role === 'seller' ? '/seller' : '/account';
  return <header className="site-header">
    <div className="utility-bar"><div className="container utility-inner"><span>Кыргызстандын бардык аймактарында</span><span><MapPin size={13}/> Жергиликтүү сатуучулар • Ыңгайлуу тандоо</span></div></div>
    <div className="container main-nav">
      <Link to="/" className="brand" aria-label="BazarGo башкы бет"><span className="brand-symbol">b<span>.</span></span><span className="brand-word">Bazar<span>Go</span><small>БИР БАЗАР, МИҢ МҮМКҮНЧҮЛҮК</small></span></Link>
      <form className="header-search" onSubmit={submit}><Search size={19}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Эмне издеп жатасыз? Мисалы, iPhone 13..."/><button type="submit">Издөө</button></form>
      <div className="nav-actions"><Link to="/favorites" className="nav-icon-link"><Heart size={19}/><span>Избранное</span></Link><Link to="/cart" className="nav-icon-link cart-nav"><ShoppingBag size={19}/><span>Корзина</span>{cart.reduce((sum, item) => sum + item.quantity, 0) > 0 && <b>{cart.reduce((sum, item) => sum + item.quantity, 0)}</b>}</Link><Link to={accountPath} className="account-link"><UserRound size={18}/><span>{user ? 'Кабинет' : 'Кирүү'}</span></Link><button className="mobile-toggle" onClick={() => setMobileOpen((value) => !value)} aria-label="Меню ачуу">{mobileOpen ? <X/> : <MenuIcon/>}</button></div>
    </div>
    <div className="category-nav"><div className="container category-nav-inner"><button className="all-categories" onClick={() => setCategoryOpen((value) => !value)}><Grid2X2 size={16}/> Категориялар <ChevronRight size={15}/></button><nav className="quick-categories"><Link to="/products?category=Унаалар">Унаалар</Link><Link to="/products?category=Батирлер">Кыймылсыз мүлк</Link><Link to="/products?category=Телефондор">Телефондор</Link><Link to="/products?category=Кийим%20жана%20бут%20кийим">Кийим</Link><Link to="/products?category=Жумуш">Жумуш</Link><Link to="/products?category=Кызматтар">Кызматтар</Link></nav><Link to={user?.role === 'seller' || user?.role === 'admin' ? '/seller' : '/register?role=seller'} className="post-ad-button"><Plus size={17}/> Жарыя берүү</Link></div></div>
    {categoryOpen && <div className="category-dropdown"><div className="container category-dropdown-grid">{CATEGORIES.map(({ name, icon: Icon }) => <Link key={name} to={`/products?category=${encodeURIComponent(name)}`} onClick={() => setCategoryOpen(false)}><Icon size={18}/>{name}<ChevronRight size={14}/></Link>)}</div></div>}
    {mobileOpen && <div className="mobile-menu"><Link to="/products">Бардык жарыялар</Link><Link to="/favorites">Избранное</Link><Link to="/cart">Корзина</Link><Link to={accountPath}>Жеке кабинет</Link><Link to="/seller">Сатуучу кабинети</Link></div>}
  </header>;
}

function Footer() {
  return <footer className="site-footer"><div className="container footer-grid"><div className="footer-about"><Link to="/" className="brand footer-brand"><span className="brand-symbol">b<span>.</span></span><span className="brand-word">Bazar<span>Go</span></span></Link><p>Сатып алуу, сатуу жана керектүү кызматтарды табуу үчүн бирдиктүү жергиликтүү маркетплейс.</p></div><div><b>Каталог</b><Link to="/products">Бардык жарыялар</Link><Link to="/products?category=Унаалар">Унаалар</Link><Link to="/products?category=Батирлер">Кыймылсыз мүлк</Link><Link to="/products?category=Электроника">Электроника</Link></div><div><b>Колдонуучуларга</b><Link to="/account">Жеке кабинет</Link><Link to="/favorites">Избранное</Link><Link to="/cart">Корзина</Link><Link to="/register?role=seller">Сатуучу болуу</Link></div><div><b>Байланыш</b><span>hello@bazargo.kg</span><span>Бишкек, Кыргызстан</span><small>Демо платформа • 2026</small></div></div><div className="container footer-bottom"><span>© 2026 BazarGo. Бардык укуктар корголгон.</span><span>Коопсуз соода • Жергиликтүү мүмкүнчүлүктөр</span></div></footer>;
}

function FavoriteButton({ product, initial = product.is_favorite }) {
  const user = useSelector((state) => state.auth.user);
  const [saved, setSaved] = useState(Boolean(initial));
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  useEffect(() => setSaved(Boolean(initial)), [initial, product.id]);
  const toggle = async (event) => {
    event.preventDefault(); event.stopPropagation();
    if (!user) { navigate('/login?next=/favorites'); return; }
    setBusy(true);
    try { if (saved) await api(`/favorites/${product.id}`, { method: 'DELETE' }); else await api(`/favorites/${product.id}`, { method: 'POST' }); setSaved(!saved); }
    catch (error) { window.alert(error.message); }
    finally { setBusy(false); }
  };
  return <button type="button" className={`favorite-button ${saved ? 'is-saved' : ''}`} onClick={toggle} disabled={busy} aria-label="Избранного кошуу"><Heart size={18} fill={saved ? 'currentColor' : 'none'}/></button>;
}

function ProductCard({ product }) {
  const dispatch = useDispatch();
  const isGoods = product.listing_type === 'Товар';
  return <article className="listing-card">
    <Link to={`/products/${product.id}`} className="listing-photo"><ProductImage src={product.image} alt={product.title}/><span className="listing-category">{product.category}</span>{product.is_demo && <span className="demo-tag">Үлгү</span>}{product.is_imported && <span className="imported-tag">Өнөктөш булак</span>}<FavoriteButton product={product}/></Link>
    <div className="listing-body"><div className="listing-meta"><span><MapPin size={12}/>{product.city || 'Кыргызстан'}</span><span><Clock3 size={12}/>{dateLabel(product.created_at)}</span></div><Link to={`/products/${product.id}`} className="listing-title">{product.title}</Link><div className="listing-extra"><span>{product.condition || product.listing_type}</span>{product.negotiable && <span>Соодалашуу бар</span>}</div><div className="listing-footer"><div><strong>{money(product.price)}</strong>{product.listing_type !== 'Товар' && <small>{product.listing_type === 'Ижара' ? 'айына' : product.listing_type === 'Кызмат' ? 'кызмат акысы' : product.listing_type === 'Жумуш' ? 'айлык' : ''}</small>}</div>{isGoods ? <button className="quick-cart" onClick={() => dispatch(addToCart(product))} title="Корзинага кошуу"><Plus size={18}/></button> : <Link to={`/products/${product.id}`} className="view-ad">Көрүү <ArrowUpRight size={15}/></Link>}</div></div>
  </article>;
}

function SectionHeading({ eyebrow, title, action = '/products', actionText = 'Баарын көрүү' }) {
  return <div className="section-heading"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2></div><Link to={action} className="section-action">{actionText}<ArrowUpRight size={16}/></Link></div>;
}

function Home() {
  const [featured, setFeatured] = useState([]);
  const [fresh, setFresh] = useState([]);
  const [counts, setCounts] = useState({ total: 0, categories: CATEGORIES.length });
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    Promise.all([api('/products?limit=8&sort=popular'), api('/products?limit=8&sort=newest')])
      .then(([popular, newest]) => { setFeatured(popular.items); setFresh(newest.items); setCounts({ total: popular.total, categories: CATEGORIES.length }); })
      .catch((error) => console.error(error)).finally(() => setLoading(false));
  }, []);
  return <main>
    <section className="hero-section"><div className="container hero-layout"><div className="hero-copy"><span className="hero-kicker"><span/> КЫРГЫЗСТАНДАГЫ УНИВЕРСАЛДУУ МАРКЕТПЛЕЙС</span><h1>Издегениңдин<br/>баары <em>ушул жерде.</em></h1><p>Унаа, үй, техника, кийим, кызмат жана миңдеген башка мүмкүнчүлүктөр. Сатып ал, сат же керектүү нерсеңди тап.</p><div className="hero-actions"><Link to="/products" className="button button-primary">Жарыяларды көрүү <ArrowUpRight size={18}/></Link><Link to="/register?role=seller" className="button button-light">Жарыя берүү <Plus size={17}/></Link></div><div className="hero-proof"><div><b>{counts.total.toLocaleString('ky-KG')}+</b><span>жарыя</span></div><i/><div><b>{counts.categories}</b><span>категория</span></div><i/><div><b>7 күн</b><span>жеткиликтүүлүк</span></div></div></div><div className="hero-visual"><div className="hero-orbit orbit-one"/><div className="hero-orbit orbit-two"/><div className="hero-main-image"><ProductImage src="https://images.unsplash.com/photo-1490481651871-ab68de25d43d?w=1200" alt="BazarGo маркетплейс"/></div><div className="hero-floating float-top"><span className="float-icon"><Sparkles size={18}/></span><span><b>Бир базар</b><small>Көп мүмкүнчүлүк</small></span></div><div className="hero-floating float-bottom"><span className="float-icon dark"><MapPin size={18}/></span><span><b>Кыргызстандын ичинде</b><small>Жергиликтүү жарыялар</small></span></div><div className="hero-stamp">FIND<br/>YOUR<br/>NEXT.</div></div></div></section>
    <SponsoredAds placement="home"/>
    <section className="container trust-strip"><div><Truck/><span><b>Жергиликтүү соода</b><small>Шаарыңдан издегин</small></span></div><div><ShieldCheck/><span><b>Ачык маалымат</b><small>Сатуучу менен түз байланыш</small></span></div><div><Heart/><span><b>Өзүңө жакканды сакта</b><small>Избранного топто</small></span></div><div><BadgeCheck/><span><b>Жарыяны өзүң башкар</b><small>Сатуучу кабинети</small></span></div></section>
    <section className="container section-block"><SectionHeading eyebrow="ЭМНЕНИ ИЗДЕП ЖАТАСЫҢ?" title="Популярдуу категориялар"/><div className="category-cards">{CATEGORIES.slice(0, 12).map(({ name, icon: Icon, group }, index) => <Link key={name} to={`/products?category=${encodeURIComponent(name)}`} className={`category-card tone-${index % 6}`}><span className="category-icon"><Icon size={23}/></span><span className="category-card-name">{name}</span><small>{group}</small><ArrowUpRight className="category-arrow" size={16}/></Link>)}</div><div className="all-category-link"><Link to="/products">Бардык 21 категорияны көрүү <ArrowRight size={16}/></Link></div></section>
    <section className="section-band"><div className="container section-block"><SectionHeading eyebrow="КӨП КАРАЛГАН ЖАРЫЯЛАР" title="Популярдуу сунуштар"/><div className="listing-grid">{loading ? <div className="loading-state">Жарыялар жүктөлүүдө...</div> : featured.map((product) => <ProductCard key={product.id} product={product}/>)}</div></div></section>
    <section className="container section-block"><SectionHeading eyebrow="ЖАҢЫ КОШУЛГАНДАР" title="Акыркы жарыялар"/><div className="listing-grid">{fresh.slice(0, 4).map((product) => <ProductCard key={product.id} product={product}/>)}</div><div className="center-action"><Link to="/products" className="button button-outline">Бардык жарыяларды көрүү <ArrowRight size={17}/></Link></div></section>
    <section className="container sell-cta"><div><span className="eyebrow">BAZARGO'ДО САТ</span><h2>Өзүңдүн жарыяңды<br/>бүгүн жайгаштыр.</h2><p>Товар, унаа, батир же кызмат — бир нече кадам менен жарыяла.</p><Link to="/register?role=seller" className="button button-primary">Сатуучу катары катталуу <ArrowUpRight size={17}/></Link></div><div className="sell-cta-art"><div className="cta-circle"><Store size={54}/></div><div className="cta-chip chip-one"><Check size={15}/> Жөнөкөй жарыялоо</div><div className="cta-chip chip-two"><Star size={15}/> Жаңы кардарлар</div></div></section>
  </main>;
}

function Products() {
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const [filters, setFilters] = useState({ q: params.get('q') || '', category: params.get('category') || '', city: params.get('city') || '', condition: params.get('condition') || '', type: params.get('type') || '', minPrice: params.get('minPrice') || '', maxPrice: params.get('maxPrice') || '', sort: params.get('sort') || 'newest' });
  const [data, setData] = useState({ items: [], total: 0, pages: 1 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [mobileFilters, setMobileFilters] = useState(false);
  useEffect(() => { setFilters({ q: params.get('q') || '', category: params.get('category') || '', city: params.get('city') || '', condition: params.get('condition') || '', type: params.get('type') || '', minPrice: params.get('minPrice') || '', maxPrice: params.get('maxPrice') || '', sort: params.get('sort') || 'newest' }); setPage(1); }, [location.search]);
  useEffect(() => {
    const query = new URLSearchParams({ ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== '')), page: String(page), limit: '24' });
    setLoading(true); api(`/products?${query.toString()}`).then(setData).catch((error) => console.error(error)).finally(() => setLoading(false));
  }, [filters, page]);
  const update = (key, value) => setFilters((current) => ({ ...current, [key]: value }));
  const apply = (event) => { event.preventDefault(); const next = new URLSearchParams(); Object.entries(filters).forEach(([key, value]) => { if (value) next.set(key, value); }); navigate(`/products?${next.toString()}`); };
  const clear = () => { setFilters({ q: '', category: '', city: '', condition: '', type: '', minPrice: '', maxPrice: '', sort: 'newest' }); navigate('/products'); };
  return <main className="container page-content"><div className="breadcrumbs"><Link to="/">Башкы бет</Link><ChevronRight size={14}/><span>Жарыялар</span></div><div className="catalog-heading"><div><span className="eyebrow">BAZARGO КАТАЛОГУ</span><h1>{filters.category || 'Бардык жарыялар'}</h1><p>Керектүү товарды, кызматты же сунушту табыңыз.</p></div><button className="mobile-filter-toggle" onClick={() => setMobileFilters((value) => !value)}><Filter size={17}/> Фильтрлер</button></div>
    <SponsoredAds placement="catalog"/>
    <div className="catalog-layout"><aside className={`filter-sidebar ${mobileFilters ? 'filters-open' : ''}`}><div className="filter-title"><h3><SlidersHorizontal size={18}/> Фильтрлер</h3><button onClick={clear}>Тазалоо</button></div><form onSubmit={apply}>
      <label className="filter-label">Издөө<input value={filters.q} onChange={(e) => update('q', e.target.value)} placeholder="Жарыяны издөө..."/></label>
      <label className="filter-label">Категория<select value={filters.category} onChange={(e) => update('category', e.target.value)}><option value="">Бардык категориялар</option>{CATEGORIES.map((category) => <option key={category.name} value={category.name}>{category.name}</option>)}</select></label>
      <label className="filter-label">Шаар<select value={filters.city} onChange={(e) => update('city', e.target.value)}><option value="">Бардык шаарлар</option>{CITIES.map((city) => <option key={city}>{city}</option>)}</select></label>
      <div className="filter-field"><span>Баасы (сом)</span><div className="price-inputs"><input type="number" min="0" placeholder="Мин" value={filters.minPrice} onChange={(e) => update('minPrice', e.target.value)}/><input type="number" min="0" placeholder="Макс" value={filters.maxPrice} onChange={(e) => update('maxPrice', e.target.value)}/></div></div>
      <label className="filter-label">Абалы<select value={filters.condition} onChange={(e) => update('condition', e.target.value)}><option value="">Баары</option><option>Жаңы</option><option>Колдонулган</option><option>Жакшы абалда</option></select></label>
      <label className="filter-label">Жарыя түрү<select value={filters.type} onChange={(e) => update('type', e.target.value)}><option value="">Баары</option><option>Товар</option><option>Унаа</option><option>Ижара</option><option>Кыймылсыз мүлк</option><option>Кызмат</option><option>Жумуш</option><option>Жаныбар</option></select></label>
      <label className="filter-label">Иреттөө<select value={filters.sort} onChange={(e) => update('sort', e.target.value)}><option value="newest">Жаңылары биринчи</option><option value="popular">Көп каралгандар</option><option value="price-asc">Арзанынан кымбатына</option><option value="price-desc">Кымбатынан арзанына</option><option value="oldest">Эскилери биринчи</option></select></label>
      <button className="button button-primary filter-submit" type="submit">Жыйынтыкты көрсөтүү</button>
    </form></aside><section className="catalog-results"><div className="results-toolbar"><span><b>{data.total.toLocaleString('ky-KG')}</b> жарыя табылды</span><span className="sort-mobile">{filters.sort === 'newest' ? 'Жаңылары' : 'Фильтр активдүү'}</span></div>{loading ? <div className="loading-state">Жарыялар жүктөлүүдө...</div> : data.items.length ? <><div className="listing-grid">{data.items.map((product) => <ProductCard key={product.id} product={product}/>)}</div>{data.pages > 1 && <div className="pagination"><button disabled={page <= 1} onClick={() => setPage((value) => value - 1)}><ArrowLeft size={16}/> Мурунку</button><span>{page} / {data.pages}</span><button disabled={page >= data.pages} onClick={() => setPage((value) => value + 1)}>Кийинки <ArrowRight size={16}/></button></div>}</> : <div className="empty-state"><Search size={34}/><h3>Жарыя табылган жок</h3><p>Фильтрлерди өзгөртүп же башка сөз менен издеп көрүңүз.</p><button className="button button-outline" onClick={clear}>Фильтрлерди тазалоо</button></div>}</section></div></main>;
}

function ProductDetail() {
  const { id } = useParams();
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('Саламатсызбы! Бул жарыя боюнча маалымат алсам болобу?');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState('');
  const [error, setError] = useState('');
  const user = useSelector((state) => state.auth.user);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  useEffect(() => { setLoading(true); api(`/products/${id}`).then(setProduct).catch((e) => setError(e.message)).finally(() => setLoading(false)); }, [id]);
  const sendInquiry = async (event) => { event.preventDefault(); if (!user) { navigate(`/login?next=/products/${id}`); return; } setSending(true); setSent(''); setError(''); try { await api('/inquiries', { method: 'POST', body: JSON.stringify({ product_id: Number(id), message }) }); setSent('Билдирүүңүз сатуучуга жөнөтүлдү.'); } catch (e) { setError(e.message); } finally { setSending(false); } };
  if (loading) return <main className="container page-content"><div className="loading-state">Жарыя жүктөлүүдө...</div></main>;
  if (!product) return <main className="container page-content"><div className="empty-state"><h2>{error || 'Жарыя табылган жок'}</h2><Link to="/products" className="button button-primary">Каталогго кайтуу</Link></div></main>;
  const isGoods = product.listing_type === 'Товар';
  return <main className="container page-content"><div className="breadcrumbs"><Link to="/">Башкы бет</Link><ChevronRight size={14}/><Link to="/products">Каталог</Link><ChevronRight size={14}/><span>{product.category}</span></div><div className="detail-layout"><section className="detail-gallery"><div className="detail-main-photo"><ProductImage src={product.image} alt={product.title}/>{product.is_demo && <span className="demo-tag">Үлгү жарыя</span>}{product.is_imported && <span className="imported-tag">Өнөктөш булак</span>}</div><div className="detail-image-note"><ShieldCheck size={17}/> Сатып алардан мурун товарды жана сатуучуну өзүңүз текшериңиз.</div></section><section className="detail-info"><div className="detail-tags"><span>{product.category}</span><span>{product.condition}</span></div><h1>{product.title}</h1><div className="detail-meta"><span><MapPin size={15}/>{product.city}</span><span><Eye size={15}/>{product.views} көрүү</span><span><Clock3 size={15}/>{dateLabel(product.created_at)}</span></div><div className="detail-price">{money(product.price)}{product.negotiable && <small>Баасы сүйлөшүлөт</small>}</div><p className="detail-description">{product.description || 'Сатуучу бул жарыяга кошумча сүрөттөмө киргизе элек.'}</p>{Object.entries(product.attributes || {}).filter(([, value]) => String(value).trim()).length > 0 && <div className="attribute-panel"><h3>Негизги мүнөздөмөлөр</h3><div>{Object.entries(product.attributes || {}).filter(([, value]) => String(value).trim()).map(([key, value]) => <span key={key}><small>{ATTRIBUTE_LABELS[key] || key}</small><b>{value}</b></span>)}</div></div>}<div className="seller-card"><div className="seller-avatar">{(product.seller_name || 'B').slice(0, 1).toUpperCase()}</div><div className="seller-details"><b>{product.seller_name || 'BazarGo сатуучусу'}</b><span><BadgeCheck size={14}/> BazarGo колдонуучусу</span><small><MapPin size={12}/>{product.seller_city || product.city}</small></div><FavoriteButton product={product}/></div>{isGoods && <button className="button button-primary detail-cart" onClick={() => dispatch(addToCart(product))}><ShoppingBag size={18}/> Корзинага кошуу</button>}
      {product.contact_phone && product.contact_phone_consent && <a className="button button-outline detail-phone" href={`tel:${product.contact_phone}`} onClick={() => trackEvent('contact_click', window.location.pathname, Number(product.id))}><Phone size={18}/> {product.contact_phone}</a>}
      {product.is_imported && <div className="source-attribution"><ShieldCheck size={16}/><span>Маалымат булагы: <b>{product.source_name}</b>{product.source_url && <> · <a href={product.source_url} target="_blank" rel="noopener noreferrer">Баштапкы жарыяны көрүү <ArrowUpRight size={13}/></a></>}</span></div>}
      <form className="inquiry-form" onSubmit={sendInquiry}><h3><MessageCircle size={18}/> Сатуучуга билдирүү</h3><textarea value={message} onChange={(e) => setMessage(e.target.value)} rows="3" maxLength="1500"/><button className="button button-dark" disabled={sending}><Send size={16}/>{sending ? 'Жөнөтүлүүдө...' : 'Билдирүү жөнөтүү'}</button>{sent && <p className="success-text"><Check size={15}/>{sent}</p>}{error && <p className="error-text">{error}</p>}</form><small className="safety-note">Коопсуздук үчүн алдын ала төлөм жөнөтүүдөн мурун сатуучунун маалыматын текшериңиз.</small></section></div></main>;
}

function Favorites() {
  const user = useSelector((state) => state.auth.user);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const reload = () => api('/favorites').then(setItems).catch((e) => setError(e.message)).finally(() => setLoading(false));
  useEffect(() => { if (user) reload(); else setLoading(false); }, [user]);
  return <main className="container page-content"><div className="breadcrumbs"><Link to="/">Башкы бет</Link><ChevronRight size={14}/><span>Избранное</span></div><div className="catalog-heading"><div><span className="eyebrow">САКТАЛГАН ЖАРЫЯЛАР</span><h1>Избранное</h1><p>Сизге жаккан сунуштар ушул жерде сакталат.</p></div></div>{!user ? <div className="empty-state"><Heart size={34}/><h3>Аккаунтка кириңиз</h3><p>Избранное тизмеңизди көрүү үчүн аккаунтка кириңиз.</p><Link to="/login" className="button button-primary">Кирүү</Link></div> : loading ? <div className="loading-state">Жүктөлүүдө...</div> : error ? <div className="error-text">{error}</div> : items.length ? <div className="listing-grid">{items.map((product) => <ProductCard key={product.id} product={product}/>)}</div> : <div className="empty-state"><Heart size={34}/><h3>Азырынча сакталган жарыя жок</h3><p>Каталогдон жаккан жарыяларыңызды жүрөк белгиси менен сактаңыз.</p><Link to="/products" className="button button-primary">Каталогду көрүү</Link></div>}</main>;
}

function Cart() {
  const cart = useSelector((state) => state.cart);
  const user = useSelector((state) => state.auth.user);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState(user?.phone || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const checkout = async (event) => { event.preventDefault(); if (!user) { navigate('/login?next=/cart'); return; } setBusy(true); setError(''); try { await api('/orders', { method: 'POST', body: JSON.stringify({ items: cart.map(({ id, quantity }) => ({ id, quantity })), address, phone }) }); dispatch(clearCart()); navigate('/account'); } catch (e) { setError(e.message); } finally { setBusy(false); } };
  return <main className="container page-content"><div className="breadcrumbs"><Link to="/">Башкы бет</Link><ChevronRight size={14}/><span>Корзина</span></div><div className="catalog-heading"><div><span className="eyebrow">СИЗДИН ТАНДООҢУЗ</span><h1>Корзина</h1></div></div>{!cart.length ? <div className="empty-state"><ShoppingBag size={36}/><h3>Корзина азырынча бош</h3><p>Каталогдон керектүү товарларды тандаңыз.</p><Link to="/products" className="button button-primary">Товарларды көрүү</Link></div> : <div className="cart-layout"><section className="cart-items">{cart.map((item) => <div className="cart-row" key={item.id}><ProductImage src={item.image} alt={item.title}/><div className="cart-row-info"><Link to={`/products/${item.id}`}>{item.title}</Link><b>{money(item.price)}</b><span>{item.city}</span></div><div className="quantity-control"><button onClick={() => dispatch(changeQty({ id: item.id, quantity: item.quantity - 1 }))}><Minus size={14}/></button><b>{item.quantity}</b><button onClick={() => dispatch(changeQty({ id: item.id, quantity: item.quantity + 1 }))}><Plus size={14}/></button></div><button className="remove-cart" onClick={() => dispatch(removeFromCart(item.id))}><Trash2 size={17}/></button></div>)}</section><form className="checkout-card" onSubmit={checkout}><h3>Заказ маалыматы</h3><div className="checkout-total"><span>Товарлар</span><b>{money(total)}</b></div><div className="checkout-total"><span>Жеткирүү</span><small>Сатуучу менен макулдашуу</small></div><div className="checkout-total checkout-grand"><span>Жалпы</span><b>{money(total)}</b></div><label>Жеткирүү дареги<input required value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Бишкек, көчө жана үй"/></label><label>Телефон номери<input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+996 700 000 000"/></label>{error && <p className="error-text">{error}</p>}<button className="button button-primary checkout-button" disabled={busy}>{busy ? 'Жөнөтүлүүдө...' : 'Заказды ырастоо'} <ArrowUpRight size={17}/></button><small>Демо версияда онлайн төлөм кошулган эмес.</small></form></div>}</main>;
}

function AuthPage({ mode }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const [name, setName] = useState(''); const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [phone, setPhone] = useState(''); const [city, setCity] = useState('Бишкек');
  const [accountRole, setAccountRole] = useState(new URLSearchParams(location.search).get('role') === 'seller' ? 'seller' : 'customer');
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (event) => { event.preventDefault(); setBusy(true); setError(''); try { const data = await api(`/auth/${mode === 'register' ? 'register' : 'login'}`, { method: 'POST', body: JSON.stringify({ name, email, password, phone, city, role: accountRole }) }); dispatch(setAuth(data)); const next = new URLSearchParams(location.search).get('next'); navigate(next || (data.user.role === 'admin' ? '/admin' : data.user.role === 'seller' ? '/seller' : '/account')); } catch (e) { setError(e.message); } finally { setBusy(false); } };
  return <main className="auth-page"><div className="auth-art"><div className="auth-art-logo">b<span>.</span></div><span className="eyebrow">BAZARGO COMMUNITY</span><h2>Жакшы табылгалар<br/>ушул <em>жерде.</em></h2><p>Сатып ал, сат, тап. Кыргызстандагы жергиликтүү мүмкүнчүлүктөр бир платформада.</p><div className="auth-art-shape"><ShoppingBag size={72}/></div></div><form className="auth-form" onSubmit={submit}><span className="eyebrow">{mode === 'register' ? 'КОШУЛУҢУЗ' : 'КАЙРА КЕЛГЕНИҢИЗГЕ КУБАНЫЧТАБЫЗ'}</span><h1>{mode === 'register' ? 'Аккаунт түзүү' : 'Кабинетке кирүү'}</h1><p>{mode === 'register' ? 'BazarGo мүмкүнчүлүктөрүн колдонуу үчүн катталыңыз.' : 'Аккаунтуңузга кирип, соодаңызды улантыңыз.'}</p>{mode === 'register' && <><label>Аты-жөнү<input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Атыңыз"/></label><label>Аккаунт түрү<select value={accountRole} onChange={(e) => setAccountRole(e.target.value)}><option value="customer">Сатып алуучу</option><option value="seller">Сатуучу</option></select></label><label>Телефон<input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+996 700 000 000"/></label><label>Шаар<select value={city} onChange={(e) => setCity(e.target.value)}>{CITIES.map((value) => <option key={value}>{value}</option>)}</select></label></>}<label>Email<input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com"/></label><label>Сырсөз<input required minLength="8" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Кеминде 8 белги"/></label>{error && <p className="error-text">{error}</p>}<button className="button button-primary auth-submit" disabled={busy}>{busy ? 'Күтө туруңуз...' : mode === 'register' ? 'Аккаунт түзүү' : 'Кирүү'} <ArrowUpRight size={17}/></button><div className="auth-switch">{mode === 'register' ? 'Аккаунтуңуз барбы?' : 'Аккаунтуңуз жокпу?'} <Link to={mode === 'register' ? '/login' : '/register'}>{mode === 'register' ? 'Кирүү' : 'Катталуу'}</Link></div>{mode === 'login' && <div className="demo-logins"><b>Тест аккаунттары</b><span>Кардар: user@bazargo.kg / demo1234</span><span>Сатуучу: seller@bazargo.kg / demo1234</span><span>Админ: admin@bazargo.kg / demo1234</span></div>}</form></main>;
}

function ListingForm({ initial, onSave, onCancel, busy }) {
  const [form, setForm] = useState(initial || { title: '', description: '', price: '', category: 'Телефондор', image: '', stock: 1, city: 'Бишкек', condition: 'Жаңы', listing_type: 'Товар', contact_phone: '', contact_phone_consent: false, attributes: {}, negotiable: false });
  const [imageMode, setImageMode] = useState('url');
  const [error, setError] = useState('');
  const change = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const fileChange = (event) => { const file = event.target.files?.[0]; if (!file) return; if (file.size > 3 * 1024 * 1024) { setError('Сүрөт 3 MBдан кичине болушу керек.'); return; } const reader = new FileReader(); reader.onload = () => { change('image', reader.result); setImageMode('file'); setError(''); }; reader.onerror = () => setError('Сүрөттү окуу мүмкүн болгон жок.'); reader.readAsDataURL(file); };
  const submit = (event) => { event.preventDefault(); setError(''); if (!form.title.trim() || !form.price || Number(form.price) <= 0) { setError('Аталышын жана туура баасын жазыңыз.'); return; } if (!form.image) { setError('Сүрөттүн URL дарегин киргизиңиз же сүрөт жүктөңүз.'); return; } onSave({ ...form, price: Number(form.price), stock: Number(form.stock), negotiable: Boolean(form.negotiable), contact_phone_consent: Boolean(form.contact_phone_consent) }); };
  return <form className="listing-editor" onSubmit={submit}><div className="editor-head"><div><span className="eyebrow">ЖАРЫЯНЫН МААЛЫМАТЫ</span><h2>{initial?.id ? 'Жарыяны өзгөртүү' : 'Жаңы жарыя кошуу'}</h2></div><button type="button" className="icon-close" onClick={onCancel}><X/></button></div><div className="editor-grid"><label>Жарыянын аталышы<input required maxLength="120" value={form.title} onChange={(e) => change('title', e.target.value)} placeholder="Мисалы: iPhone 14 Pro 256 GB"/></label><label>Баасы (сом)<input required type="number" min="1" value={form.price} onChange={(e) => change('price', e.target.value)} placeholder="0"/></label><label>Категория<select value={form.category} onChange={(e) => { const nextCategory = e.target.value; const typeMap = { 'Унаалар': 'Унаа', 'Батирлер': 'Кыймылсыз мүлк', 'Үйлөр жана дачалар': 'Кыймылсыз мүлк', 'Жер тилкелери': 'Кыймылсыз мүлк', 'Жумуш': 'Жумуш', 'Кызматтар': 'Кызмат', 'Билим берүү': 'Кызмат', 'Жаныбарлар': 'Жаныбар' }; setForm((current) => ({ ...current, category: nextCategory, attributes: {}, listing_type: typeMap[nextCategory] || 'Товар' })); }}>{CATEGORIES.map((category) => <option key={category.name}>{category.name}</option>)}</select></label><label>Жарыянын түрү<select value={form.listing_type} onChange={(e) => change('listing_type', e.target.value)}><option>Товар</option><option>Унаа</option><option>Ижара</option><option>Кыймылсыз мүлк</option><option>Кызмат</option><option>Жумуш</option><option>Жаныбар</option></select></label><label>Шаар<select value={form.city} onChange={(e) => change('city', e.target.value)}>{CITIES.map((city) => <option key={city}>{city}</option>)}</select></label><label>Абалы<select value={form.condition} onChange={(e) => change('condition', e.target.value)}><option>Жаңы</option><option>Колдонулган</option><option>Жакшы абалда</option></select></label><label>Телефон<input value={form.contact_phone} onChange={(e) => change('contact_phone', e.target.value)} placeholder="+996 700 000 000"/></label><label className="checkbox-field"><input type="checkbox" checked={Boolean(form.contact_phone_consent)} onChange={(e) => change('contact_phone_consent', e.target.checked)}/> Телефонумду жарыяда көрсөтүүгө макулмун</label><label>Кампадагы саны<input type="number" min="0" value={form.stock} onChange={(e) => change('stock', e.target.value)}/></label>{(ATTRIBUTE_FIELDS[form.category] || (['Электроника','Үй техникасы','Аксессуарлар'].includes(form.category) ? [['brand','Бренд'],['model','Модель']] : [])).map(([key,label]) => <label key={key}>{label}<input value={form.attributes?.[key] || ''} onChange={(e) => change('attributes', { ...(form.attributes || {}), [key]: e.target.value })} placeholder={label}/></label>)}<div className="editor-full image-editor"><span className="editor-label">Сүрөт</span><div className="image-source-tabs"><button type="button" className={imageMode === 'url' ? 'active' : ''} onClick={() => setImageMode('url')}>URL дарек</button><button type="button" className={imageMode === 'file' ? 'active' : ''} onClick={() => setImageMode('file')}>Файл жүктөө</button></div>{imageMode === 'url' ? <input value={form.image.startsWith('data:') ? '' : form.image} onChange={(e) => change('image', e.target.value)} placeholder="https://... сүрөттүн шилтемеси"/> : <label className="upload-zone"><Upload size={20}/><span>Сүрөт тандаңыз (3 MB чейин)</span><input type="file" accept="image/*" onChange={fileChange}/></label>}{form.image && <div className="image-preview"><ProductImage src={form.image} alt="Товар сүрөтүнүн алдын ала көрүнүшү"/><button type="button" onClick={() => change('image', '')}><Trash2 size={15}/> Өчүрүү</button></div>}</div><label className="editor-full">Сүрөттөмө<textarea rows="4" maxLength="5000" value={form.description} onChange={(e) => change('description', e.target.value)} placeholder="Абалы, өзгөчөлүктөрү жана башка маалымат..."/></label><label className="checkbox-field editor-full"><input type="checkbox" checked={Boolean(form.negotiable)} onChange={(e) => change('negotiable', e.target.checked)}/> Баасын сүйлөшүүгө болот</label></div>{error && <p className="error-text">{error}</p>}<div className="editor-actions"><button className="button button-outline" type="button" onClick={onCancel}>Жокко чыгаруу</button><button className="button button-primary" disabled={busy}>{busy ? 'Сакталууда...' : 'Жарыяны сактоо'} <ArrowUpRight size={16}/></button></div></form>;
}

function SellerDashboard({ admin = false }) {
  const user = useSelector((state) => state.auth.user);
  const dispatch = useDispatch(); const navigate = useNavigate();
  const [products, setProducts] = useState([]); const [orders, setOrders] = useState([]); const [inquiries, setInquiries] = useState([]); const [stats, setStats] = useState(null);
  const [editing, setEditing] = useState(null); const [showForm, setShowForm] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [tab, setTab] = useState('listings');
  const load = async () => { try { const [listingData, orderData, inquiryData] = await Promise.all([admin ? api('/admin/listings') : api('/products?limit=60'), api('/orders'), api('/inquiries')]); setProducts(admin ? listingData : listingData.items.filter((p) => p.seller_id === user?.id)); setOrders(orderData); setInquiries(inquiryData); if (admin) setStats(await api('/admin/stats')); } catch (e) { setError(e.message); } };
  useEffect(() => { if (!user) { navigate('/login'); return; } if (!admin && !['seller', 'admin'].includes(user.role)) { navigate('/account'); return; } load(); }, []);
  const save = async (form) => { setBusy(true); setError(''); try { if (editing?.id) await api(`/products/${editing.id}`, { method: 'PUT', body: JSON.stringify(form) }); else await api('/products', { method: 'POST', body: JSON.stringify(form) }); setShowForm(false); setEditing(null); await load(); } catch (e) { setError(e.message); } finally { setBusy(false); } };
  const deleteListing = async (id) => { if (!window.confirm('Бул жарыяны өчүрөсүзбү?')) return; try { await api(`/products/${id}`, { method: 'DELETE' }); load(); } catch (e) { setError(e.message); } };
  const changeStatus = async (id, status) => { try { await api(`/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }); load(); } catch (e) { setError(e.message); } };
  const markRead = async (id) => { try { await api(`/inquiries/${id}/read`, { method: 'PATCH' }); load(); } catch (e) { setError(e.message); } };
  const signOut = () => { dispatch(logout()); navigate('/'); };
  return <main className="container page-content dashboard-page"><div className="dashboard-header"><div><span className="eyebrow">{admin ? 'BAZARGO CONTROL CENTER' : 'SELLER STUDIO'}</span><h1>{admin ? 'Администратор панели' : 'Сатуучу кабинети'}<span>.</span></h1><p>Кош келиңиз, {user?.name}. Жарыяларыңызды жана билдирүүлөрдү башкарыңыз.</p></div><button className="button button-outline" onClick={signOut}><LogOut size={16}/> Чыгуу</button></div>{error && <p className="error-text">{error}</p>}
    {admin && stats && <div className="admin-stats">{[['Колдонуучулар', stats.users, UserRound], ['Активдүү жарыялар', stats.products, Package], ['Заказдар', stats.orders, ShoppingBag], ['Билдирүүлөр', stats.inquiries, MessageCircle], ['Категориялар', stats.categories, Grid2X2], ['Жүгүртүү', money(stats.revenue), ArrowUpRight]].map(([label, value, Icon]) => <div className="admin-stat" key={label}><Icon size={20}/><span>{label}</span><b>{value}</b></div>)}</div>}
    <div className="dashboard-tabs"><button className={tab === 'listings' ? 'active' : ''} onClick={() => setTab('listings')}><Package size={17}/> Жарыялар <b>{products.length}</b></button><button className={tab === 'orders' ? 'active' : ''} onClick={() => setTab('orders')}><ShoppingBag size={17}/> Заказдар <b>{orders.length}</b></button><button className={tab === 'messages' ? 'active' : ''} onClick={() => setTab('messages')}><MessageCircle size={17}/> Билдирүүлөр <b>{inquiries.filter((item) => item.status === 'Жаңы').length}</b></button></div>
    {tab === 'listings' && <><div className="dashboard-section-head"><div><h2>{admin ? 'Бардык жарыялар' : 'Менин жарыяларым'}</h2><p>Жарыяларды кошуңуз, түзөтүңүз же өчүрүңүз.</p></div>{!admin && <button className="button button-primary" onClick={() => { setEditing(null); setShowForm(true); }}><Plus size={17}/> Жарыя кошуу</button>}</div>{showForm && <ListingForm key={editing?.id || 'new'} initial={editing} onSave={save} onCancel={() => { setShowForm(false); setEditing(null); }} busy={busy}/>}<div className="dashboard-listings">{products.length ? products.map((product) => <div className="dashboard-listing" key={product.id}><ProductImage src={product.image} alt={product.title}/><div className="dashboard-listing-info"><b>{product.title}</b><span>{product.category} • {product.city}</span><strong>{money(product.price)}</strong></div>{admin && <span className="demo-tag">{product.is_demo ? 'Үлгү' : 'Колдонуучу'}</span>}<div className="dashboard-listing-actions"><button onClick={() => { setEditing(product); setShowForm(true); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><Pencil size={15}/> Өзгөртүү</button><button className="danger-action" onClick={() => deleteListing(product.id)}><Trash2 size={15}/> Өчүрүү</button></div></div>) : <div className="empty-state"><Package size={32}/><h3>Жарыялар азырынча жок</h3><p>Биринчи жарыяңызды кошуп көрүңүз.</p></div>}</div></>}
    {tab === 'orders' && <div className="dashboard-table-wrap"><h2>Заказдарды башкаруу</h2>{orders.length ? <table className="dashboard-table"><thead><tr><th>Заказ</th><th>Кардар</th><th>Сумма</th><th>Статус</th><th>Башкаруу</th></tr></thead><tbody>{orders.map((order) => <tr key={order.id}><td>#{order.id}<small>{dateLabel(order.created_at)}</small></td><td>{order.customer_name || user?.name}</td><td>{money(order.total)}</td><td><span className="order-status">{order.status}</span></td><td><select value={order.status} onChange={(e) => changeStatus(order.id, e.target.value)}><option>Жаңы</option><option>Кабыл алынды</option><option>Жөнөтүлдү</option><option>Аяктады</option><option>Жокко чыгарылды</option></select></td></tr>)}</tbody></table> : <div className="empty-state"><ShoppingBag size={30}/><h3>Заказдар жок</h3></div>}</div>}
    {tab === 'messages' && <div className="inbox-list"><h2>Кардарлардын билдирүүлөрү</h2>{inquiries.length ? inquiries.map((item) => <article className="inbox-message" key={item.id}><div><b>{item.sender_name}</b><span>{item.product_title} • {dateLabel(item.created_at)}</span><p>{item.message}</p></div><div><span className="order-status">{item.status}</span>{item.status === 'Жаңы' && <button onClick={() => markRead(item.id)}>Окулду деп белгилөө</button>}<a href={`mailto:${item.sender_email}`}>Email менен жооп берүү</a></div></article>) : <div className="empty-state"><MessageCircle size={30}/><h3>Билдирүүлөр жок</h3><p>Кардарлардан келген билдирүүлөр ушул жерде көрүнөт.</p></div>}</div>}
  </main>;
}

function Account() {
  const user = useSelector((state) => state.auth.user); const dispatch = useDispatch(); const navigate = useNavigate();
  const [orders, setOrders] = useState([]); const [profile, setProfile] = useState({ name: user?.name || '', phone: user?.phone || '', city: user?.city || 'Бишкек' }); const [saving, setSaving] = useState(false); const [message, setMessage] = useState('');
  useEffect(() => { if (!user) navigate('/login'); else api('/orders').then(setOrders).catch((e) => setMessage(e.message)); }, []);
  const saveProfile = async (event) => { event.preventDefault(); setSaving(true); setMessage(''); try { const data = await api('/auth/profile', { method: 'PUT', body: JSON.stringify(profile) }); dispatch(setAuth({ user: data.user, token: localStorage.getItem('bazargo-token') })); setMessage('Профиль сакталды.'); } catch (e) { setMessage(e.message); } finally { setSaving(false); } };
  if (!user) return null;
  return <main className="container page-content account-page"><div className="dashboard-header"><div><span className="eyebrow">MY BAZARGO</span><h1>Салам, {user.name}<span>.</span></h1><p>Жеке маалыматыңыз жана заказдарыңыз.</p></div><button className="button button-outline" onClick={() => { dispatch(logout()); navigate('/'); }}><LogOut size={16}/> Чыгуу</button></div><div className="account-grid"><form className="profile-card" onSubmit={saveProfile}><h2>Жеке маалымат</h2><label>Аты-жөнү<input value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })}/></label><label>Email<input value={user.email} disabled/></label><label>Телефон<input value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })}/></label><label>Шаар<select value={profile.city} onChange={(e) => setProfile({ ...profile, city: e.target.value })}>{CITIES.map((city) => <option key={city}>{city}</option>)}</select></label><button className="button button-primary" disabled={saving}>{saving ? 'Сакталууда...' : 'Маалыматты сактоо'}</button>{message && <p className="success-text">{message}</p>}</form><section className="orders-card"><div className="dashboard-section-head"><div><h2>Менин заказдарым</h2><p>Сатып алуулар тарыхы.</p></div><span className="count-pill">{orders.length}</span></div>{orders.length ? orders.map((order) => <div className="account-order" key={order.id}><div><b>Заказ #{order.id}</b><small>{dateLabel(order.created_at)} • {order.items?.length || 0} товар</small></div><div><b>{money(order.total)}</b><small>{order.status}</small></div></div>) : <div className="empty-inline">Азырынча заказ жок. <Link to="/products">Каталогду көрүү</Link></div>}</section></div></main>;
}

function NotFound() { return <main className="container page-content"><div className="empty-state"><h1>404</h1><h3>Бул барак табылган жок</h3><Link to="/" className="button button-primary">Башкы бетке кайтуу</Link></div></main>; }

export default function App() {
  return <><AnalyticsTracker/><Header/><Routes><Route path="/" element={<Home/>}/><Route path="/products" element={<Products/>}/><Route path="/products/:id" element={<ProductDetail/>}/><Route path="/favorites" element={<Favorites/>}/><Route path="/cart" element={<Cart/>}/><Route path="/login" element={<AuthPage mode="login"/>}/><Route path="/register" element={<AuthPage mode="register"/>}/><Route path="/seller" element={<SellerDashboard/>}/><Route path="/admin" element={<AdminSuite/>}/><Route path="/account" element={<Account/>}/><Route path="*" element={<NotFound/>}/></Routes><Footer/></>;
}
