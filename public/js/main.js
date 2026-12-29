import { api } from './api.js';
import { lang, t } from './i18n/index.js';
import { session } from './session.js';
import { emptyState, renderScreen, setLoading, showSnackbar } from './ui.js';
import { loadAdmin } from './views/admin.js';
import { loadBill } from './views/bill.js';
import { loadHome } from './views/home.js';

let navigation = 0;

function matchRoute() {
  const path = location.hash.slice(1) || '/';
  const bill = path.match(/^\/t\/(.+)$/);
  if (bill) return () => loadBill(bill[1]);
  if (path === '/admin') {
    if (session.role === 'admin') return loadAdmin;
    showSnackbar(t('admin_only'));
  }
  return loadHome;
}

// Loaders fetch first and return a render function, so a slow response
// for a page the user has already left is dropped.
async function navigate() {
  const current = ++navigation;
  setLoading(true);
  let render;
  try {
    render = await matchRoute()();
  } catch (error) {
    render = () => renderScreen({
      title: t('error_title'),
      back: '#/',
      content: [emptyState('receipt_long', error.message, '')],
    });
  }
  if (current !== navigation) return;
  setLoading(false);
  render();
  window.scrollTo(0, 0);
}

document.documentElement.lang = lang;
window.addEventListener('hashchange', navigate);

try {
  Object.assign(session, await api('GET', '/me'));
} catch (error) {
  showSnackbar(error.message);
}
navigate();
