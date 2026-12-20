// src/App.jsx
import { useState, useEffect } from 'react'
import { supabase } from './lib/supabaseClient'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import RegistroLecturas from './pages/RegistroLecturas'
import Cobranza from './pages/Cobranza'
import Clientes from './pages/Clientes'
import AdminAjustes from './pages/AdminAjustes'
import GastosCierres from './pages/GastosCierres'

function App() {
  const [session, setSession] = useState(null)
  const [perfil, setPerfil] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [vista, setVista] = useState('dashboard')
  const [menuAbierto, setMenuAbierto] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      if (session) cargarPerfil(session.user.id)
      else setCargando(false)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
      if (session) cargarPerfil(session.user.id)
      else {
        setPerfil(null)
        setCargando(false)
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  const cargarPerfil = async (userId) => {
    setCargando(true)
    const { data } = await supabase
      .from('perfiles')
      .select('nombre, rol')
      .eq('id', userId)
      .single()

    if (data) {
      setPerfil(data)
      setVista('dashboard')
    }
    setCargando(false)
  }

  const handleLogout = async () => {
    setMenuAbierto(false)
    await supabase.auth.signOut()
  }

  const navegar = (nuevaVista) => {
    setVista(nuevaVista)
    setMenuAbierto(false)
  }

  if (cargando) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center text-slate-500 text-sm">
        Cargando...
      </div>
    )
  }

  if (!session) return <Login />

  if (!perfil) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 text-center space-y-3 max-w-sm">
          <p className="text-sm text-slate-700 font-medium">
            Tu usuario no tiene un rol asignado en la tabla <code>perfiles</code>.
          </p>
          <button
            onClick={handleLogout}
            className="bg-slate-800 text-white text-sm px-4 py-2 rounded-xl"
          >
            Cerrar sesión
          </button>
        </div>
      </div>
    )
  }

  const esAdmin = perfil.rol === 'ADMIN'
  const esLecturista = perfil.rol === 'LECTURISTA'
  const esCaja = perfil.rol === 'CAJA'

  const opcionesMenu = [
    { id: 'dashboard', label: 'Inicio / Dashboard', visible: true },
    { id: 'lecturas', label: 'Lecturas', visible: esAdmin || esLecturista },
    { id: 'cobranza', label: 'Cobranza y Recibos', visible: esAdmin || esCaja },
    { id: 'clientes', label: 'Clientes e Historial', visible: esAdmin },
    { id: 'gastos', label: 'Gastos y Cierres', visible: esAdmin },
    { id: 'ajustes', label: 'Tarifario y Notas', visible: esAdmin }
  ].filter((op) => op.visible)

  const tituloActual = opcionesMenu.find((o) => o.id === vista)?.label || 'Control de Agua'

  return (
    <div className="min-h-screen bg-slate-100">
      {/* Encabezado superior con botón de tres rayas */}
      <header className="bg-slate-900 text-white px-4 py-3 shadow-md sticky top-0 z-30 print:hidden">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMenuAbierto(true)}
              aria-label="Abrir menú"
              className="p-2 -ml-2 rounded-lg hover:bg-slate-800 transition"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <div>
              <h1 className="text-sm font-bold leading-tight">{tituloActual}</h1>
              <p className="text-[11px] text-slate-300 leading-tight">
                {perfil.nombre || 'Usuario'} · {perfil.rol}
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Fondo oscuro + Menú lateral desplegable */}
      {menuAbierto && (
        <div className="fixed inset-0 z-40 flex print:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMenuAbierto(false)}
          />
          <aside className="relative w-72 max-w-[82vw] bg-white h-full shadow-2xl flex flex-col justify-between p-4 z-50">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <p className="font-bold text-slate-900 text-sm">Control de Agua PWA</p>
                  <p className="text-xs text-slate-500">{perfil.rol}</p>
                </div>
                <button
                  onClick={() => setMenuAbierto(false)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 text-sm font-bold"
                >
                  ✕
                </button>
              </div>

              <nav className="space-y-1">
                {opcionesMenu.map((op) => (
                  <button
                    key={op.id}
                    onClick={() => navegar(op.id)}
                    className={`w-full text-left px-3.5 py-3 rounded-xl text-sm font-semibold transition ${
                      vista === op.id
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {op.label}
                  </button>
                ))}
              </nav>
            </div>

            <button
              onClick={handleLogout}
              className="w-full text-left px-3.5 py-3 rounded-xl text-sm font-semibold text-rose-600 hover:bg-rose-50 border border-rose-200 transition"
            >
              Cerrar sesión
            </button>
          </aside>
        </div>
      )}

      {/* Contenido de la vista seleccionada */}
      <main>
        {vista === 'dashboard' && <Dashboard perfil={perfil} onNavegar={navegar} />}
        {vista === 'lecturas' && (esAdmin || esLecturista) && <RegistroLecturas />}
        {vista === 'cobranza' && (esAdmin || esCaja) && <Cobranza />}
        {vista === 'clientes' && esAdmin && <Clientes />}
        {vista === 'gastos' && esAdmin && <GastosCierres />}
        {vista === 'ajustes' && esAdmin && <AdminAjustes />}
      </main>
    </div>
  )
}

export default App
