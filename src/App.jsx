// src/App.jsx
import { useState, useEffect } from 'react'
import { supabase } from './lib/supabaseClient'
import Login from './pages/Login'
import RegistroLecturas from './pages/RegistroLecturas'
import Cobranza from './pages/Cobranza'
import Clientes from './pages/Clientes'
import AdminAjustes from './pages/AdminAjustes'

function App() {
  const [session, setSession] = useState(null)
  const [perfil, setPerfil] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [vista, setVista] = useState('lecturas')

  useEffect(() => {
    // 1. Verificar sesión actual al abrir la app
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      if (session) {
        cargarPerfil(session.user.id)
      } else {
        setCargando(false)
      }
    })

    // 2. Escuchar cambios de inicio / cierre de sesión
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
      if (session) {
        cargarPerfil(session.user.id)
      } else {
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
      if (data.rol === 'CAJA') setVista('cobranza')
      else setVista('lecturas')
    }
    setCargando(false)
  }

  const handleLogout = async () => {
    await supabase.auth.signOut()
  }

  if (cargando) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center text-slate-500 text-sm">
        Cargando...
      </div>
    )
  }

  if (!session) {
    return <Login />
  }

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

  return (
    <div className="pb-16">
      {vista === 'lecturas' && (esAdmin || esLecturista) && <RegistroLecturas />}
      {vista === 'cobranza' && (esAdmin || esCaja) && <Cobranza />}
      {vista === 'clientes' && esAdmin && <Clientes />}
      {vista === 'ajustes' && esAdmin && <AdminAjustes />}

      {/* Barra inferior según rol */}
      <nav className="fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 shadow-lg z-20 print:hidden">
        <div className={`max-w-lg mx-auto grid ${esAdmin ? 'grid-cols-5' : 'grid-cols-2'}`}>
          {(esAdmin || esLecturista) && (
            <button
              onClick={() => setVista('lecturas')}
              className={`py-3 text-xs font-semibold transition ${
                vista === 'lecturas'
                  ? 'text-blue-700 border-t-2 border-blue-700 bg-blue-50/50'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Lecturas
            </button>
          )}

          {(esAdmin || esCaja) && (
            <button
              onClick={() => setVista('cobranza')}
              className={`py-3 text-xs font-semibold transition ${
                vista === 'cobranza'
                  ? 'text-emerald-700 border-t-2 border-emerald-700 bg-emerald-50/50'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Cobranza
            </button>
          )}

          {esAdmin && (
            <button
              onClick={() => setVista('clientes')}
              className={`py-3 text-xs font-semibold transition ${
                vista === 'clientes'
                  ? 'text-slate-900 border-t-2 border-slate-800 bg-slate-100/80'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Clientes
            </button>
          )}

          {esAdmin && (
            <button
              onClick={() => setVista('ajustes')}
              className={`py-3 text-xs font-semibold transition ${
                vista === 'ajustes'
                  ? 'text-amber-700 border-t-2 border-amber-600 bg-amber-50/60'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Ajustes
            </button>
          )}

          <button
            onClick={handleLogout}
            className="py-3 text-xs font-semibold text-rose-600 hover:bg-rose-50 transition"
          >
            Salir
          </button>
        </div>
      </nav>
    </div>
  )
}

export default App
