import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import {
  Activity, ArrowDownToLine, ArrowUpRight, BarChart3, Bell, CheckCircle2,
  CircleAlert, ExternalLink, Megaphone, Package, Play, Power, RefreshCw,
  ShieldCheck, Trash2, Users, XCircle
} from 'lucide-react';
import { api } from './api';
import { logout } from './app/store';

const money = (value) => `${new Intl.NumberFormat('ky-KG').format(Number(value) || 0)} сом`;
const shortDate = (value) => value ? new Date(value.replace(' ', 'T') + (value.includes('Z') ? '' : 'Z')).toLocaleDateString('ky-KG', { day: 'numeric', month: 'short' }) : '—';

function Metric({ icon: Icon, label, value, hint }) {
  return <article className="enterprise-metric"><span className="enterprise-metric-icon"><Icon size={19}/></span><div><small>{label}</small><strong>{value ?? '—'}</strong><em>{hint}</em></div></article>;
}

export default function AdminSuite() {
  const user = useSelector((state) => state.auth.user);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [tab, setTab] = useState('overview');
  const [stats, setStats] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [imports, setImports] = useState({ sources: [], runs: [], allowedHosts: [] });
  const [users, setUsers] = useState([]);
  const [pendingListings, setPendingListings] = useState([]);
  const [adminListings, setAdminListings] = useState([]);
  const [orders, setOrders] = useState([]);
  const [inquiries, setInquiries] = useState([]);
  const [ads, setAds] = useState([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [sourceForm, setSourceForm] = useState({ name: '', url: '', intervalSeconds: 60, autoPublish: false, consentConfirmed: false });
  const [adForm, setAdForm] = useState({ title: '', imageUrl: '', targetUrl: '', placement: 'home', status: 'draft' });

  const loadAll = useCallback(async () => {
    setError('');
    try {
      const [s, a, i, u, pending, listingRows, orderRows, inquiryRows, ad] = await Promise.all([
        api('/admin/stats'), api('/admin/analytics'), api('/admin/import/status'), api('/admin/users'), api('/admin/pending-listings'),
        api('/admin/listings'), api('/orders'), api('/inquiries'), api('/admin/ads')
      ]);
      setStats(s); setAnalytics(a); setImports(i); setUsers(u); setPendingListings(pending); setAdminListings(listingRows); setOrders(orderRows); setInquiries(inquiryRows); setAds(ad);
    } catch (e) { setError(e.message); }
  }, []);

  useEffect(() => {
    if (!user) { navigate('/login'); return; }
    if (user.role !== 'admin') { navigate('/'); return; }
    loadAll();
  }, [user, navigate, loadAll]);

  const runImport = async () => {
    setBusy(true); setNotice(''); setError('');
    try {
      const result = await api('/admin/import/run', { method: 'POST', body: '{}' });
      const summary = (result.results || []).map((item) => `${item.source}: ${item.message}`).join(' · ');
      setNotice(summary || 'Импорт иштей турган булактар табылган жок.');
      await loadAll();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  const addSource = async (event) => {
    event.preventDefault(); setBusy(true); setNotice(''); setError('');
    try {
      await api('/admin/import/sources', { method: 'POST', body: JSON.stringify(sourceForm) });
      setSourceForm({ name: '', url: '', intervalSeconds: 60, autoPublish: false, consentConfirmed: false });
      setNotice('Маалымат булагы кошулду. Worker аны белгиленген интервалда текшерет.'); await loadAll();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  const toggleSource = async (source, key) => {
    try {
      await api(`/admin/import/sources/${source.id}`, { method: 'PATCH', body: JSON.stringify({
        enabled: key === 'enabled' ? !source.enabled : Boolean(source.enabled),
        autoPublish: key === 'auto_publish' ? !source.auto_publish : Boolean(source.auto_publish)
      }) });
      await loadAll();
    } catch (e) { setError(e.message); }
  };

  const removeSource = async (id) => {
    if (!window.confirm('Бул маалымат булагын өчүрөсүзбү? Импорттолгон жарыялар өчпөйт.')) return;
    try { await api(`/admin/import/sources/${id}`, { method: 'DELETE' }); await loadAll(); }
    catch (e) { setError(e.message); }
  };

  const createAd = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try { await api('/admin/ads', { method: 'POST', body: JSON.stringify(adForm) }); setAdForm({ title: '', imageUrl: '', targetUrl: '', placement: 'home', status: 'draft' }); setNotice('Жарнама сакталды.'); await loadAll(); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  const changeAdStatus = async (ad, status) => {
    try { await api(`/admin/ads/${ad.id}`, { method: 'PATCH', body: JSON.stringify({ status }) }); await loadAll(); }
    catch (e) { setError(e.message); }
  };
  const deleteAd = async (id) => {
    if (!window.confirm('Жарнаманы өчүрөсүзбү?')) return;
    try { await api(`/admin/ads/${id}`, { method: 'DELETE' }); await loadAll(); }
    catch (e) { setError(e.message); }
  };

  const changeOrderStatus = async (order, status) => {
    try { await api(`/orders/${order.id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }); await loadAll(); }
    catch (e) { setError(e.message); }
  };
  const markInquiryRead = async (item) => {
    try { await api(`/inquiries/${item.id}/read`, { method: 'PATCH' }); await loadAll(); }
    catch (e) { setError(e.message); }
  };
  const moderateListing = async (listing, status) => {
    try {
      await api(`/admin/listings/${listing.id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
      setNotice(status === 'active' ? 'Жарыя активдештирилди.' : 'Жарыя четке кагылды.');
      await loadAll();
    } catch (e) { setError(e.message); }
  };

  if (!user || user.role !== 'admin') return null;
  const nav = [
    ['overview', 'Көрсөткүчтөр', BarChart3], ['imports', 'Авто импорт', RefreshCw],
    ['listings', 'Жарыялар', Package], ['users', 'Колдонуучулар', Users], ['activity', 'Заказдар жана билдирүүлөр', Activity], ['ads', 'Жарнамалар', Megaphone]
  ];
  const maxViews = Math.max(1, ...(analytics?.daily || []).map((row) => Number(row.page_views) || 0));

  return <main className="container page-content enterprise-admin">
    <div className="enterprise-admin-head">
      <div><span className="eyebrow">BAZARGO CONTROL CENTER</span><h1>Башкаруу борбору<span>.</span></h1><p>Салам, {user.name}. Маркетплейстин өсүшүн жана автоматташтырылган булактарын көзөмөлдө.</p></div>
      <div className="enterprise-head-actions"><span className="admin-live"><i/> Система иштеп жатат</span><button className="button button-outline" onClick={() => { dispatch(logout()); navigate('/'); }}>Чыгуу</button></div>
    </div>
    <nav className="enterprise-tabs">{nav.map(([id, label, Icon]) => <button key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}><Icon size={16}/>{label}</button>)}</nav>
    {error && <div className="enterprise-alert error"><CircleAlert size={17}/>{error}</div>}
    {notice && <div className="enterprise-alert success"><CheckCircle2 size={17}/>{notice}</div>}

    {tab === 'overview' && <>
      <div className="enterprise-metrics">
        <Metric icon={Users} label="Катталган колдонуучулар" value={stats?.users?.toLocaleString('ky-KG')} hint={`Бүгүн +${stats?.usersToday || 0}`}/>
        <Metric icon={Activity} label="Бүгүнкү коноктор" value={analytics?.visitorsToday?.toLocaleString('ky-KG')} hint={`Азыр активдүү: ${analytics?.onlineNow || 0}`}/>
        <Metric icon={BarChart3} label="Барак көрүүлөр" value={analytics?.pageViewsToday?.toLocaleString('ky-KG')} hint="Бүгүн"/>
        <Metric icon={Package} label="Активдүү жарыялар" value={stats?.products?.toLocaleString('ky-KG')} hint={`Жаңы: ${stats?.productsToday || 0}`}/>
        <Metric icon={ArrowDownToLine} label="Импорттолгон жарыялар" value={stats?.importedProducts?.toLocaleString('ky-KG')} hint={`Текшерүүдө: ${stats?.pendingProducts || 0}`}/>
        <Metric icon={MessageCircleIcon} label="Байланыш басуулары" value={analytics?.contactClicksToday?.toLocaleString('ky-KG')} hint="Бүгүн"/>
      </div>
      <div className="enterprise-panels">
        <section className="enterprise-panel wide"><div className="enterprise-panel-head"><div><h2>Акыркы 14 күн</h2><p>Күнүмдүк барак көрүүлөрүнүн динамикасы</p></div><span className="panel-chip">Аналитика</span></div>
          <div className="enterprise-chart">{(analytics?.daily || []).map((row) => <div className="chart-column" key={row.day} title={`${row.day}: ${row.page_views} көрүү, ${row.visitors} конок`}><div className="chart-bar-wrap"><i style={{ height: `${Math.max(3, (Number(row.page_views) / maxViews) * 100)}%` }}/></div><small>{shortDate(row.day)}</small></div>)}</div>
        </section>
        <section className="enterprise-panel"><div className="enterprise-panel-head"><div><h2>Категориялар</h2><p>Жарыялардын саны боюнча</p></div></div>
          <div className="enterprise-rank-list">{(analytics?.topCategories || []).map((item, index) => <div className="enterprise-rank" key={item.category}><b>{index + 1}</b><span>{item.category}</span><strong>{item.listings}</strong></div>)}</div>
        </section>
        <section className="enterprise-panel"><div className="enterprise-panel-head"><div><h2>Тренддеги жарыялар</h2><p>Көрүүлөр боюнча</p></div></div>
          <div className="enterprise-rank-list">{(analytics?.topProducts || []).map((item, index) => <div className="enterprise-rank product-rank" key={item.id}><b>{index + 1}</b><span>{item.title}<small>{item.category}</small></span><strong>{item.views}</strong></div>)}</div>
        </section>
      </div>
      <div className="enterprise-footnote"><ShieldCheck size={16}/> Аналитикада IP дарек же чийки сессия ID сакталбайт. Коноктор күн ичиндеги анонимдүү сессиялар катары эсептелет.</div>
    </>}

    {tab === 'imports' && <div className="enterprise-stack">
      <section className="enterprise-panel"><div className="enterprise-panel-head"><div><h2>Өнөктөш булактардан автоматтык импорт</h2><p>Текшерүү ар 10 секундда иштейт, ар бир булактын интервалын кеминде 60 секунд кылып коёбуз.</p></div><button className="button button-primary" onClick={runImport} disabled={busy}><Play size={15}/>{busy ? 'Иштеп жатат...' : 'Азыр импорттоо'}</button></div>
        <div className="import-hosts"><b>Уруксат берилген домендер:</b> {imports.allowedHosts?.length ? imports.allowedHosts.join(', ') : 'Азырынча кошула элек. Сервердин .env файлындагы IMPORT_ALLOWED_HOSTS параметрин толтуруңуз.'}</div>
        <form className="enterprise-form" onSubmit={addSource}>
          <label>Булактын аталышы<input required value={sourceForm.name} onChange={(e) => setSourceForm({ ...sourceForm, name: e.target.value })} placeholder="Мисалы: Өнөктөш дүкөн"/></label>
          <label>JSON feed HTTPS URL<input required type="url" value={sourceForm.url} onChange={(e) => setSourceForm({ ...sourceForm, url: e.target.value })} placeholder="https://partner.example/feed.json"/></label>
          <label>Текшерүү аралыгы<select value={sourceForm.intervalSeconds} onChange={(e) => setSourceForm({ ...sourceForm, intervalSeconds: Number(e.target.value) })}><option value={60}>Ар 1 мүнөт</option><option value={300}>Ар 5 мүнөт</option><option value={900}>Ар 15 мүнөт</option><option value={3600}>Ар 1 саат</option></select></label>
          <label>Жарыялоо режими<select value={sourceForm.autoPublish ? 'auto' : 'review'} onChange={(e) => setSourceForm({ ...sourceForm, autoPublish: e.target.value === 'auto' })}><option value="review">Админ текшергенден кийин</option><option value="auto">Автоматтык жарыялоо</option></select></label>
          <label className="enterprise-check"><input type="checkbox" required checked={sourceForm.consentConfirmed} onChange={(e) => setSourceForm({ ...sourceForm, consentConfirmed: e.target.checked })}/> Мен бул маалымат булагын колдонууга укугум бар экенин жана сатылуучунун маалыматын өткөрүүгө тиешелүү уруксат алынганын ырастайм.</label>
          <button className="button button-primary" disabled={busy}>Булакты кошуу</button>
        </form>
      </section>
      <section className="enterprise-panel"><div className="enterprise-panel-head"><div><h2>Туташкан булактар</h2><p>Система булактарды өз интервалында текшерет.</p></div><span className="panel-chip">{imports.sources?.length || 0} булак</span></div>
        {imports.sources?.length ? <div className="enterprise-table-wrap"><table className="enterprise-table"><thead><tr><th>Булак</th><th>Интервал</th><th>Статус</th><th>Авто жарыя</th><th>Башкаруу</th></tr></thead><tbody>{imports.sources.map((source) => <tr key={source.id}><td><b>{source.name}</b><small>{source.url}</small></td><td>{source.interval_seconds >= 3600 ? `${source.interval_seconds / 3600} саат` : `${source.interval_seconds / 60} мүнөт`}</td><td><span className={`state-pill ${source.last_status === 'Ийгиликтүү' ? 'ok' : source.last_status === 'Ката' ? 'bad' : ''}`}>{source.last_status}</span><small>{source.last_error || (source.last_run_at ? shortDate(source.last_run_at) : 'Азырынча иштетиле элек')}</small></td><td>{source.auto_publish ? 'Күйүк' : 'Текшерүүдө'}</td><td className="table-actions"><button onClick={() => toggleSource(source, 'enabled')}>{source.enabled ? 'Токтотуу' : 'Күйгүзүү'}</button><button onClick={() => toggleSource(source, 'auto_publish')}>{source.auto_publish ? 'Кол менен' : 'Авто'}</button><button className="danger-link" onClick={() => removeSource(source.id)}><Trash2 size={14}/></button></td></tr>)}</tbody></table></div> : <p className="enterprise-empty">Азырынча булак кошулган жок. Алгач өнөктөштөн расмий JSON feed алыңыз.</p>}
      </section>
      <section className="enterprise-panel"><div className="enterprise-panel-head"><div><h2>Текшерүүнү күтүп жаткан жарыялар</h2><p>Автоматтык жарыялоосу өчүк болгон булактардан келген жарыялар.</p></div><span className="panel-chip">{pendingListings.length} жарыя</span></div>
        {pendingListings.length ? <div className="enterprise-table-wrap"><table className="enterprise-table"><thead><tr><th>Жарыя</th><th>Булак</th><th>Шаар</th><th>Баасы</th><th>Аракет</th></tr></thead><tbody>{pendingListings.map((listing) => <tr key={listing.id}><td><b>{listing.title}</b><small>{listing.category}</small></td><td>{listing.source_name || 'Сатуучу'}</td><td>{listing.city}</td><td>{money(listing.price)}</td><td className="table-actions"><button onClick={() => moderateListing(listing, 'active')}>Жарыялоо</button><button className="danger-link" onClick={() => moderateListing(listing, 'rejected')}>Четке кагуу</button></td></tr>)}</tbody></table></div> : <p className="enterprise-empty">Текшерүүнү күтүп жаткан жарыя жок.</p>}
      </section>
      <section className="enterprise-panel"><div className="enterprise-panel-head"><div><h2>Акыркы импорт аракеттери</h2><p>Ар бир иштетүүнүн жыйынтыгы.</p></div></div>
        {imports.runs?.length ? <div className="enterprise-table-wrap"><table className="enterprise-table"><thead><tr><th>Булак</th><th>Убакыт</th><th>Статус</th><th>Алынды</th><th>Импорт/Жаңыртуу</th><th>Өткөрүлдү</th></tr></thead><tbody>{imports.runs.map((run) => <tr key={run.id}><td>{run.source_name || 'Өчүрүлгөн булак'}</td><td>{shortDate(run.started_at)}</td><td>{run.status}</td><td>{run.fetched_count}</td><td>{run.imported_count}</td><td>{run.skipped_count}</td></tr>)}</tbody></table></div> : <p className="enterprise-empty">Импорт тарыхы азырынча жок.</p>}
      </section>
    </div>}

    {tab === 'users' && <section className="enterprise-panel"><div className="enterprise-panel-head"><div><h2>Колдонуучулар</h2><p>Акыркы катталган аккаунттар (биринчи 500).</p></div><span className="panel-chip">{users.length} аккаунт</span></div><div className="enterprise-table-wrap"><table className="enterprise-table"><thead><tr><th>Аты</th><th>Email</th><th>Роль</th><th>Шаар</th><th>Катталган</th></tr></thead><tbody>{users.map((person) => <tr key={person.id}><td>{person.name}</td><td>{person.email}</td><td>{person.role}</td><td>{person.city}</td><td>{shortDate(person.created_at)}</td></tr>)}</tbody></table></div></section>}

    {tab === 'listings' && <section className="enterprise-panel"><div className="enterprise-panel-head"><div><h2>Бардык жарыялар</h2><p>Колдонуучулар жана өнөктөш булактардан келген жарыялар.</p></div><span className="panel-chip">{adminListings.length} көрсөтүлдү</span></div>
      <div className="enterprise-table-wrap"><table className="enterprise-table"><thead><tr><th>Жарыя</th><th>Булак/сатуучу</th><th>Баасы</th><th>Көрүү</th><th>Статус</th><th>Башкаруу</th></tr></thead><tbody>{adminListings.map((listing) => <tr key={listing.id}><td><b>{listing.title}</b><small>{listing.category} · {listing.city}</small></td><td>{listing.is_imported ? listing.source_name : listing.seller_name || 'Сатуучу'}</td><td>{money(listing.price)}</td><td>{listing.views}</td><td>{listing.status}</td><td className="table-actions">{listing.status !== 'active' && <button onClick={() => moderateListing(listing, 'active')}>Жарыялоо</button>}{listing.status === 'active' && <button onClick={() => moderateListing(listing, 'removed')}>Токтотуу</button>}<button className="danger-link" onClick={() => moderateListing(listing, 'rejected')}>Четке кагуу</button></td></tr>)}</tbody></table></div>
    </section>}

    {tab === 'activity' && <div className="enterprise-stack"><section className="enterprise-panel"><div className="enterprise-panel-head"><div><h2>Заказдар</h2><p>Жалпы заказдардын абалын башкаруу.</p></div></div>
      {orders.length ? <div className="enterprise-table-wrap"><table className="enterprise-table"><thead><tr><th>Заказ</th><th>Кардар</th><th>Сумма</th><th>Дата</th><th>Статус</th><th>Өзгөртүү</th></tr></thead><tbody>{orders.map((order) => <tr key={order.id}><td>#{order.id}</td><td>{order.customer_name || order.email || 'Кардар'}</td><td>{money(order.total)}</td><td>{shortDate(order.created_at)}</td><td>{order.status}</td><td><select value={order.status} onChange={(e) => changeOrderStatus(order, e.target.value)}><option>Жаңы</option><option>Кабыл алынды</option><option>Жөнөтүлдү</option><option>Аяктады</option><option>Жокко чыгарылды</option></select></td></tr>)}</tbody></table></div> : <p className="enterprise-empty">Заказ азырынча жок.</p>}
    </section><section className="enterprise-panel"><div className="enterprise-panel-head"><div><h2>Билдирүүлөр</h2><p>Сатуучуларга келген кардар билдирүүлөрү.</p></div></div>
      {inquiries.length ? <div className="enterprise-table-wrap"><table className="enterprise-table"><thead><tr><th>Кардар</th><th>Жарыя</th><th>Билдирүү</th><th>Статус</th><th>Аракет</th></tr></thead><tbody>{inquiries.map((item) => <tr key={item.id}><td>{item.sender_name}</td><td>{item.product_title}</td><td>{item.message}</td><td>{item.status}</td><td>{item.status === 'Жаңы' && <button onClick={() => markInquiryRead(item)}>Окулду</button>}</td></tr>)}</tbody></table></div> : <p className="enterprise-empty">Билдирүү жок.</p>}
    </section></div>}

    {tab === 'ads' && <div className="enterprise-stack"><section className="enterprise-panel"><div className="enterprise-panel-head"><div><h2>Жаңы жарнама түзүү</h2><p>Жарнаманын сүрөт домени IMPORT_ALLOWED_HOSTS тизмесинде болушу керек.</p></div></div><form className="enterprise-form" onSubmit={createAd}>
      <label>Аталышы<input required value={adForm.title} onChange={(e) => setAdForm({ ...adForm, title: e.target.value })} placeholder="Жарнаманын аталышы"/></label>
      <label>Сүрөт URL<input required type="url" value={adForm.imageUrl} onChange={(e) => setAdForm({ ...adForm, imageUrl: e.target.value })} placeholder="https://cdn.example/ad.jpg"/></label>
      <label>Өтүү шилтемеси<input required type="url" value={adForm.targetUrl} onChange={(e) => setAdForm({ ...adForm, targetUrl: e.target.value })} placeholder="https://example.com"/></label>
      <label>Жайгашуусу<select value={adForm.placement} onChange={(e) => setAdForm({ ...adForm, placement: e.target.value })}><option value="home">Башкы бет</option><option value="catalog">Каталог</option></select></label>
      <label>Статус<select value={adForm.status} onChange={(e) => setAdForm({ ...adForm, status: e.target.value })}><option value="draft">Черновик</option><option value="active">Активдүү</option><option value="paused">Токтотулган</option></select></label>
      <button className="button button-primary" disabled={busy}>Жарнаманы сактоо</button>
    </form></section>
    <section className="enterprise-panel"><div className="enterprise-panel-head"><div><h2>Жарнамалар</h2><p>Көрүүлөр жана басуулар.</p></div></div>
      {ads.length ? <div className="enterprise-table-wrap"><table className="enterprise-table"><thead><tr><th>Аталышы</th><th>Жайгашуу</th><th>Көрүү</th><th>Басуу</th><th>Статус</th><th>Аракет</th></tr></thead><tbody>{ads.map((ad) => <tr key={ad.id}><td>{ad.title}</td><td>{ad.placement}</td><td>{ad.impressions}</td><td>{ad.clicks}</td><td>{ad.status}</td><td className="table-actions"><button onClick={() => changeAdStatus(ad, ad.status === 'active' ? 'paused' : 'active')}>{ad.status === 'active' ? 'Токтотуу' : 'Жарыялоо'}</button><button className="danger-link" onClick={() => deleteAd(ad.id)}><Trash2 size={14}/></button></td></tr>)}</tbody></table></div> : <p className="enterprise-empty">Азырынча жарнама жок.</p>}
    </section></div>}
  </main>;
}

function MessageCircleIcon(props) { return <Bell {...props}/>; }
