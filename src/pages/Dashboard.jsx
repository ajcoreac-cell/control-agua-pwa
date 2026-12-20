// src/pages/Dashboard.jsx
import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabaseClient';

export default function Dashboard({ perfil, onNavegar }) {
  const [cargando, setCargando] = useState(true);
  const [datos, setDatos] = useState({
    // Admin
    ingresosMes: 0,
    gastosMes: 0,
    totalClientes: 0,
    facturasPendientes: 0,
    // Caja
    recaudadoHoy: 0,
    cobrosHoy: 0,
    efectivoHoy: 0,
    transferenciaHoy: 0,
    // Lecturista
    lecturasHoy: 0,
    lecturasMes: 0,
    totalMedidores: 0
  });

  const hoy = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  const mesActual = new Date().toISOString().slice(0, 7); // YYYY-MM

  useEffect(() => {
    const cargar = async () => {
      setCargando(true);
      const inicioMes = `${mesActual}-01`;
      const finMes = `${mesActual}-31`;

      const [
        resPagosMes,
        resGastosMes,
        resClientes,
        resPendientes,
        resMedidores,
        resLecturasMes
      ] = await Promise.all([
        supabase
          .from('pagos')
          .select('monto_pagado, metodo_pago, fecha_pago')
          .gte('fecha_pago', `${inicioMes}T00:00:00`)
          .lte('fecha_pago', `${finMes}T23:59:59`),
        supabase
          .from('gastos')
          .select('monto, fecha')
          .gte('fecha', inicioMes)
          .lte('fecha', finMes),
        supabase.from('clientes').select('id', { count: 'exact', head: true }),
        supabase
          .from('lecturas')
          .select('id', { count: 'exact', head: true })
          .in('estado_pago', ['PENDIENTE', 'PARCIAL']),
        supabase.from('medidores').select('id', { count: 'exact', head: true }),
        supabase
          .from('lecturas')
          .select('fecha_lectura')
          .eq('periodo', mesActual)
      ]);

      const pagosMes = resPagosMes.data || [];
      const gastosMesArr = resGastosMes.data || [];
      const lecturasMesArr = resLecturasMes.data || [];

      const ingresosMes = pagosMes.reduce((a, p) => a + Number(p.monto_pagado || 0), 0);
      const gastosMes = gastosMesArr.reduce((a, g) => a + Number(g.monto || 0), 0);

      const pagosHoyArr = pagosMes.filter((p) => (p.fecha_pago || '').startsWith(hoy));
      const recaudadoHoy = pagosHoyArr.reduce((a, p) => a + Number(p.monto_pagado || 0), 0);
      const efectivoHoy = pagosHoyArr
        .filter((p) => p.metodo_pago === 'EFECTIVO')
        .reduce((a, p) => a + Number(p.monto_pagado || 0), 0);
      const transferenciaHoy = pagosHoyArr
        .filter((p) => p.metodo_pago === 'TRANSFERENCIA')
        .reduce((a, p) => a + Number(p.monto_pagado || 0), 0);

      const lecturasHoy = lecturasMesArr.filter((l) => l.fecha_lectura === hoy).length;

      setDatos({
        ingresosMes,
        gastosMes,
        totalClientes: resClientes.count || 0,
        facturasPendientes: resPendientes.count || 0,
        recaudadoHoy,
        cobrosHoy: pagosHoyArr.length,
        efectivoHoy,
        transferenciaHoy,
        lecturasHoy,
        lecturasMes: lecturasMesArr.length,
        totalMedidores: resMedidores.count || 0
      });
      setCargando(false);
    };

    cargar();
  }, [hoy, mesActual]);

  const utilidadMes = datos.ingresosMes - datos.gastosMes;
  const progresoLecturas =
    datos.totalMedidores > 0
      ? Math.min(100, Math.round((datos.lecturasMes / datos.totalMedidores) * 100))
      : 0;

  if (cargando) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-slate-500 text-sm">
        Cargando resumen...
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto p-4 space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Bienvenido · Rol {perfil?.rol}
        </p>
        <h2 className="text-xl font-bold text-slate-900 mt-0.5">
          {perfil?.nombre || 'Usuario'}
        </h2>
        <p className="text-xs text-slate-400 mt-0.5">Período actual: {mesActual} · Hoy: {hoy}</p>
      </div>

      {/* --- DASHBOARD ADMIN --- */}
      {perfil?.rol === 'ADMIN' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4">
              <p className="text-xs font-semibold text-emerald-700">Ingresos del Mes</p>
              <p className="text-lg font-mono font-bold text-emerald-900 mt-1">
                C$ {datos.ingresosMes.toFixed(2)}
              </p>
            </div>
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4">
              <p className="text-xs font-semibold text-rose-700">Gastos del Mes</p>
              <p className="text-lg font-mono font-bold text-rose-900 mt-1">
                C$ {datos.gastosMes.toFixed(2)}
              </p>
            </div>
          </div>

          <div
            className={`rounded-2xl p-4 border ${
              utilidadMes >= 0
                ? 'bg-blue-50 border-blue-200 text-blue-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <p className="text-xs font-semibold uppercase tracking-wider opacity-80">
              Utilidad Neta del Mes (Ingresos - Gastos)
            </p>
            <p className="text-2xl font-mono font-bold mt-1">
              C$ {utilidadMes.toFixed(2)}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="bg-white border border-slate-200 rounded-xl p-3 text-center">
              <p className="text-[11px] text-slate-500">Clientes</p>
              <p className="text-lg font-bold text-slate-900">{datos.totalClientes}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3 text-center">
              <p className="text-[11px] text-slate-500">Pendientes</p>
              <p className="text-lg font-bold text-rose-600">{datos.facturasPendientes}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3 text-center">
              <p className="text-[11px] text-slate-500">Lecturas Mes</p>
              <p className="text-lg font-bold text-blue-700">{datos.lecturasMes}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              onClick={() => onNavegar('gastos')}
              className="bg-slate-900 hover:bg-slate-800 text-white font-semibold py-3 rounded-xl text-xs transition"
            >
              Gastos y Cierres
            </button>
            <button
              onClick={() => onNavegar('cobranza')}
              className="bg-emerald-700 hover:bg-emerald-800 text-white font-semibold py-3 rounded-xl text-xs transition"
            >
              Ir a Cobranza
            </button>
          </div>
        </div>
      )}

      {/* --- DASHBOARD CAJA --- */}
      {perfil?.rol === 'CAJA' && (
        <div className="space-y-3">
          <div className="bg-emerald-700 text-white rounded-2xl p-5 shadow-sm">
            <p className="text-xs uppercase tracking-wider text-emerald-100">
              Total Recaudado Hoy
            </p>
            <p className="text-3xl font-mono font-bold mt-1">
              C$ {datos.recaudadoHoy.toFixed(2)}
            </p>
            <p className="text-xs text-emerald-100 mt-1">
              {datos.cobrosHoy} {datos.cobrosHoy === 1 ? 'pago registrado' : 'pagos registrados'} hoy
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Efectivo Hoy</p>
              <p className="text-lg font-mono font-bold text-slate-900 mt-1">
                C$ {datos.efectivoHoy.toFixed(2)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Transferencias Hoy</p>
              <p className="text-lg font-mono font-bold text-slate-900 mt-1">
                C$ {datos.transferenciaHoy.toFixed(2)}
              </p>
            </div>
          </div>

          <button
            onClick={() => onNavegar('cobranza')}
            className="w-full bg-emerald-700 hover:bg-emerald-800 text-white font-bold py-3.5 rounded-xl text-sm transition"
          >
            Abrir Módulo de Cobranza
          </button>
        </div>
      )}

      {/* --- DASHBOARD LECTURISTA --- */}
      {perfil?.rol === 'LECTURISTA' && (
        <div className="space-y-3">
          <div className="bg-blue-700 text-white rounded-2xl p-5 shadow-sm">
            <p className="text-xs uppercase tracking-wider text-blue-100">
              Lecturas Registradas Hoy
            </p>
            <p className="text-3xl font-mono font-bold mt-1">{datos.lecturasHoy}</p>
            <p className="text-xs text-blue-100 mt-1">
              Avance del mes: {datos.lecturasMes} de {datos.totalMedidores} medidores ({progresoLecturas}%)
            </p>
            <div className="w-full bg-blue-900/50 rounded-full h-2.5 mt-3 overflow-hidden">
              <div
                className="bg-white h-2.5 rounded-full transition-all"
                style={{ width: `${progresoLecturas}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Lecturas del Mes</p>
              <p className="text-xl font-bold text-slate-900 mt-1">{datos.lecturasMes}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Por Leer</p>
              <p className="text-xl font-bold text-amber-600 mt-1">
                {Math.max(0, datos.totalMedidores - datos.lecturasMes)}
              </p>
            </div>
          </div>

          <button
            onClick={() => onNavegar('lecturas')}
            className="w-full bg-blue-700 hover:bg-blue-800 text-white font-bold py-3.5 rounded-xl text-sm transition"
          >
            Ir a Registro de Lecturas
          </button>
        </div>
      )}
    </div>
  );
}
