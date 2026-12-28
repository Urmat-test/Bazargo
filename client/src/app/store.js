import { configureStore, createSlice } from '@reduxjs/toolkit';

function readSaved(key, fallback) {
  try { const value = JSON.parse(localStorage.getItem(key) || 'null'); return value ?? fallback; }
  catch { return fallback; }
}

const cartSlice = createSlice({
  name: 'cart', initialState: readSaved('bazargo-cart', []),
  reducers: {
    addToCart: (state, action) => {
      const item = state.find((entry) => entry.id === action.payload.id);
      if (item) item.quantity = Math.min(99, item.quantity + 1);
      else state.push({ ...action.payload, quantity: 1 });
      localStorage.setItem('bazargo-cart', JSON.stringify(state));
    },
    removeFromCart: (state, action) => {
      const next = state.filter((item) => item.id !== action.payload);
      localStorage.setItem('bazargo-cart', JSON.stringify(next));
      return next;
    },
    changeQty: (state, action) => {
      const item = state.find((entry) => entry.id === action.payload.id);
      if (item) item.quantity = Math.max(1, Math.min(99, action.payload.quantity));
      localStorage.setItem('bazargo-cart', JSON.stringify(state));
    },
    clearCart: () => { localStorage.setItem('bazargo-cart', '[]'); return []; }
  }
});
const authSlice = createSlice({
  name: 'auth', initialState: { user: readSaved('bazargo-user', null), token: localStorage.getItem('bazargo-token') || '' },
  reducers: {
    setAuth: (state, action) => {
      state.user = action.payload.user; state.token = action.payload.token;
      localStorage.setItem('bazargo-user', JSON.stringify(action.payload.user));
      if (action.payload.token) localStorage.setItem('bazargo-token', action.payload.token);
    },
    logout: (state) => { state.user = null; state.token = ''; localStorage.removeItem('bazargo-user'); localStorage.removeItem('bazargo-token'); }
  }
});

export const { addToCart, removeFromCart, changeQty, clearCart } = cartSlice.actions;
export const { setAuth, logout } = authSlice.actions;
export default configureStore({ reducer: { cart: cartSlice.reducer, auth: authSlice.reducer } });
