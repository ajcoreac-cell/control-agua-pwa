import React, { useEffect, useState, useMemo } from 'react';
import { supabase } from './supabaseClient';
import { PROCESOS_COSTURA } from './constants';
import MedidasView from './components/MedidasView';
import CotizarView from './components/CotizarView';
import HistorialReportesView from './components/HistorialReportesView';
import {
  LayoutDashboard,
  Users,
  Scissors,
  FileText,
  ShoppingBag,
  Calendar,
  Ruler,
  PlusCircle,
  LogOut,
  Plus,
  Trash2,
  Loader2,
  Menu,
  X,
  Search,
  Pencil,
  Eye,
  Bell,
} from 'lucide-react';

// =========================================================================
// 1. PANTALLA DE LOGIN (Supabase Auth)
// =========================================================================
function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setError(error.message);
    setLoading(false);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#faf8f5] p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-stone-200 p-8">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-serif font-bold text-stone-900 tracking-wide">
            Daiellas
          </h1>
          <p className="text-sm text-stone-500 mt-1">Control de Atelier</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">
              Correo electrónico
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@daiellas.com"
              className="w-full px-3 py-2.5 rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-stone-800"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">
              Contraseña
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3 py-2.5 rounded-xl border border-stone-300 focus:outline-none focus:ring-2 focus:ring-stone-800"
            />
          </div>

          {error && (
            <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-2.5">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-stone-900 hover:bg-stone-800 text-white font-medium py-2.5 rounded-xl transition flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            Iniciar sesión
          </button>
        </form>
      </div>
    </div>
  );
}

// =========================================================================
// 2. APLICACIÓN PRINCIPAL
// =========================================================================
export default function App() {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Datos desde Supabase
  const [clientes, setClientes] = useState([]);
  const [insumos, setInsumos] = useState([]);
  const [cotizaciones, setCotizaciones] = useState([]);
  const [productos, setProductos] = useState([]);
  const [citas, setCitas] = useState([]);
  const [loadingData, setLoadingData] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setAuthLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  // TODAS las consultas en orden alfabético
  const cargarDatos = async () => {
    if (!session) return;
    setLoadingData(true);
    const [cRes, iRes, cotRes, pRes, citRes] = await Promise.all([
      supabase.from('clientes').select('*').order('nombre', { ascending: true }),
      supabase.from('insumos').select('*').order('nombre', { ascending: true }),
      supabase.from('cotizaciones').select('*').order('cliente', { ascending: true }),
      supabase.from('productos_venta').select('*').order('nombre', { ascending: true }),
      supabase.from('citas').select('*').order('nombre_cliente', { ascending: true }),
    ]);

    if (cRes.data) setClientes(cRes.data);
    if (iRes.data) setInsumos(iRes.data);
    if (cotRes.data) setCotizaciones(cotRes.data);
    if (pRes.data) setProductos(pRes.data);
    if (citRes.data) setCitas(citRes.data);
    setLoadingData(false);
  };

  useEffect(() => {
    cargarDatos();
  }, [session]);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#faf8f5]">
        <Loader2 className="w-6 h-6 animate-spin text-stone-700" />
      </div>
    );
  }

  if (!session) return <LoginScreen />;

  const navItems = [
    { id: 'dashboard', label: 'Inicio', icon: LayoutDashboard },
    { id: 'cotizar', label: 'Nueva Cotización', icon: PlusCircle },
    { id: 'cotizaciones', label: 'Historial y Reportes', icon: FileText },
    { id: 'medidas', label: 'Medidas', icon: Ruler },
    { id: 'citas', label: 'Calendario / Citas', icon: Calendar },
    { id: 'inventario', label: 'Inventario Ventas', icon: ShoppingBag },
    { id: 'clientes', label: 'Clientes', icon: Users },
    { id: 'insumos', label: 'Insumos', icon: Scissors },
  ];

  return (
    <div className="min-h-screen bg-[#faf8f5] text-stone-900 flex flex-col md:flex-row">
      {/* Header móvil (fijo arriba) */}
      <header className="md:hidden flex items-center justify-between bg-stone-900 text-white px-4 py-3 sticky top-0 z-30 print:hidden">
        <span className="font-serif text-xl font-bold tracking-wide">Daiellas</span>
        <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)} aria-label="Abrir menú">
          {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </header>

      {/* Fondo oscuro solo en móvil cuando el menú está abierto */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 md:hidden print:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar: flotante encima de todo en móvil, fijo a la izquierda en PC */}
      <aside
        className={`${
          mobileMenuOpen ? 'fixed inset-y-0 left-0 z-50 flex' : 'hidden'
        } md:static md:flex md:flex-col flex-col w-64 max-w-[82vw] bg-stone-900 text-stone-100 md:min-h-screen p-4 shrink-0 shadow-2xl md:shadow-none print:hidden`}
      >
        <div className="flex items-center justify-between mb-8 px-2 pt-2">
          <div>
            <h1 className="font-serif text-2xl font-bold tracking-wide text-white">Daiellas</h1>
            <p className="text-xs text-stone-400">Control de Atelier</p>
          </div>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="md:hidden text-stone-400 hover:text-white p-1"
            aria-label="Cerrar menú"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="space-y-1 flex-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium
