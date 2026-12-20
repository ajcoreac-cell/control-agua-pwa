// src/pages/GastosCierres.jsx
import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../lib/supabaseClient';

const CATEGORIAS = [
  { id: 'INSUMOS', label: 'Compra de Insumos' },
  { id: 'PERSONAL', label: 'Pago de Personal' },
  { id: 'MOVILIZACION', label: 'Movilización' },
  { id: 'FACTURAS', label: 'Facturas / Servicios' },
  { id: 'OTROS', label: 'Otros Gastos' }
];

export default function GastosCierres() {
  const [tab, setTab] = useState('gastos'); // 'gastos' | 'cierres'
  const [gastos, setGastos] = useState([]);
  const [cierres, setCierres] = useState([]);
  const [cierreAbiertoId, setCierreAbiertoId] = useState(null);

  // Formulario nuevo gasto
  const [categoria, setCategoria] = useState('INSUMOS');
  const [descripcion, setDescripcion] = useState('');
  const [monto, setMonto] = useState('');
  const [fecha, setFecha] = useState(new Date().toISOString().slice(0, 10));
  const [comprobante, setComprobante] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState(null);

  // Cierre de caja
  const [tipoCierre, setTipoCierre] = useState('DIARIO'); // 'DIARIO' | 'MENSUAL'
  const [periodoCierre, setPeriodoCierre] = useState(new Date().toISOString().slice(0, 10));
  const [resumenCierre, setResumenCierre] = useState({
    ingresos: 0,
    gastos: 0,
    utilidad: 0,
    efectivo: 0,
    transferencia: 0,
    otro: 0,
    pagos: []
  });
  const [notasCierre, setNotasCierre] = useState('');
  const [calculando, setCalculando] = useState(false);

  const cargarTodo = async () => {
    const [resGastos, resCierres] = await Promise.all([
      supabase.from('gastos').select('*').order('fecha', { ascending: false }).limit(100),
      supabase.from('cierres_caja').select('*').order('creado_en', { ascending: false }).limit(50)
    ]);
    if (resGastos.data) setGastos(resGastos.data);
    if (resCierres.data) setCierres(resCierres.data);
  };

  useEffect(() => {
    cargarTodo();
  }, []);

  const totalGastosLista = useMemo(
    () => gastos.reduce((acc, g) => acc + Number(g.monto || 0), 0),
    [gastos]
  );

  const guardarGasto = async (e) => {
    e.preventDefault();
    const numMonto = parseFloat(monto);
    if (isNaN(numMonto) || numMonto <= 0) {
      setMensaje({ tipo: 'error', texto: 'Ingresa un monto válido mayor a 0.' });
      return;
    }

    setGuardando(true);
    setMensaje(null);

    const { error } = await supabase.from('gastos').insert([
      {
        categoria,
        descripcion: descripcion.trim(),
        monto: numMonto,
        fecha,
        comprobante: comprobante.trim() || null
      }
    ]);

    setGuardando(false);
    if (error) {
      setMensaje({ tipo: 'error', texto: `Error: ${error.message}` });
      return;
    }

    setDescripcion('');
    setMonto('');
    setComprobante('');
    setMensaje({ tipo: 'ok', texto: 'Gasto registrado correctamente.' });
    await cargarTodo();
  };

  const calcularCierre = async () => {
    setCalculando(true);
    setMensaje(null);

    let inicio = `${periodoCierre}T00:00:00`;
    let fin = `${periodoCierre}T23:59:59`;
    let fechaIni = periodoCierre;
    let fechaFin = periodoCierre;

    if (tipoCierre === 'MENSUAL') {
      const mes = periodoCierre.slice(0, 7);
      fechaIni = `${mes}-01`;
      fechaFin = `${mes}-31`;
      inicio = `${fechaIni}T00:00:00`;
      fin = `${fechaFin}T23:59:59`;
    }

    const [{ data: pagosData, error: errPagos }, { data: gastosData, error: errGastos }] =
      await Promise.all([
        supabase
          .from('pagos')
          .select(`
            id,
            numero_recibo,
            monto_pagado,
            metodo_pago,
            fecha_pago,
            clientes (codigo_contrato, nombre_completo),
            lecturas (periodo)
          `)
          .gte('fecha_pago', inicio)
          .lte('fecha_pago', fin)
          .order('fecha_pago', { ascending: false }),
        supabase
          .from('gastos')
          .select('monto')
          .gte('fecha', fechaIni)
          .lte('fecha', fechaFin)
      ]);

    if (errPagos || errGastos) {
      setCalculando(false);
      setMensaje({
        tipo: 'error',
        texto: `Error al calcular: ${(errPagos || errGastos).message}`
      });
      return;
    }

    const listaPagos = (pagosData || []).map((p) => ({
      id: p.id,
      numero_recibo: p.numero_recibo,
      monto_pagado: Number(p.monto_pagado || 0),
      metodo_pago: p.metodo_pago || 'EFECTIVO',
      fecha_pago: p.fecha_pago,
      cliente: p.clientes?.nombre_completo || 'Sin nombre',
      contrato: p.clientes?.codigo_contrato || 'N/A',
      periodo: p.lecturas?.periodo || 'N/A'
    }));

    const ingresos = listaPagos.reduce((a, p) => a + p.monto_pagado, 0);
    const efectivo = listaPagos
      .filter((p) => p.metodo_pago === 'EFECTIVO')
      .reduce((a, p) => a + p.monto_pagado, 0);
    const transferencia = listaPagos
      .filter((p) => p.metodo_pago === 'TRANSFERENCIA')
      .reduce((a, p) => a + p.monto_pagado, 0);
    const otro = listaPagos
      .filter((p) => p.metodo_pago !== 'EFECTIVO' && p.metodo_pago !== 'TRANSFERENCIA')
      .reduce((a, p) => a + p.monto_pagado, 0);

    const totalG = (gastosData || []).reduce((a, g) => a + Number(g.monto || 0), 0);

    setResumenCierre({
      ingresos: Number(ingresos.toFixed(2)),
      gastos: Number(totalG.toFixed(2)),
      utilidad: Number((ingresos - totalG).toFixed(2)),
      efectivo: Number(efectivo.toFixed(2)),
      transferencia: Number(transferencia.toFixed(2)),
      otro: Number(otro.toFixed(2)),
      pagos: listaPagos
    });
    setCalculando(false);
  };

  const guardarCierre = async () => {
    setGuardando(true);
    setMensaje(null);
    const periodoGuardar =
      tipoCierre === 'MENSUAL' ? periodoCierre.slice(0, 7) : periodoCierre;

    const { error } = await supabase.from('cierres_caja').insert([
      {
        tipo: tipoCierre,
        periodo: periodoGuardar,
        total_ingresos: resumenCierre.ingresos,
        total_gastos: resumenCierre.gastos,
        utilidad: resumenCierre.utilidad,
        notas: notasCierre.trim() || null,
        detalle_pagos: resumenCierre.pagos
      }
    ]);

    setGuardando(false);
    if (error) {
      setMensaje({ tipo: 'error', texto: `Error al guardar cierre: ${error.message}` });
      return;
    }

    setNotasCierre('');
    setMensaje({ tipo: 'ok', texto: `Cierre ${tipoCierre} (${periodoGuardar}) guardado.` });
    await cargarTodo();
  };

  return (
    <div className="max-w-lg mx-auto p-4 space-y-4">
      <div className="grid grid-cols-2 bg-slate-200 p-1 rounded-xl">
        <button
          onClick={() => {
            setTab('gastos');
            setMensaje(null);
          }}
          className={`py-2 text-xs font-bold rounded-lg transition ${
            tab === 'gastos' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          Gastos / Egresos
        </button>
        <button
          onClick={() => {
            setTab('cierres');
            setMensaje(null);
          }}
          className={`py-2 text-xs font-bold rounded-lg transition ${
            tab === 'cierres' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          Cierres y Utilidad
        </button>
      </div>

      {mensaje && (
        <div
          className={`p-3 rounded-xl text-xs font-medium ${
            mensaje.tipo === 'ok'
              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              : 'bg-red-50 text-red-700 border border-red-200'
          }`}
        >
          {mensaje.texto}
        </div>
      )}

      {tab === 'gastos' ? (
        <div className="space-y-4">
          <form
            onSubmit={guardarGasto}
            className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3"
          >
            <h2 className="font-bold text-slate-900 text-sm">Registrar Nuevo Gasto</h2>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Categoría
                </label>
                <select
                  value={categoria}
                  onChange={(e) => setCategoria(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-xs"
                >
                  {CATEGORIAS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Fecha
                </label>
                <input
                  type="date"
                  required
                  value={fecha}
                  onChange={(e) => setFecha(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Descripción
              </label>
              <input
                type="text"
                required
                placeholder="Ej: Compra de cloro, combustible, pago lecturista..."
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Monto (C$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={monto}
                  onChange={(e) => setMonto(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Comprobante (opc.)
                </label>
                <input
                  type="text"
                  placeholder="N° factura / recibo"
                  value={comprobante}
                  onChange={(e) => setComprobante(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={guardando}
              className="w-full bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white font-bold py-2.5 rounded-xl text-xs transition"
            >
              {guardando ? 'Guardando...' : 'Guardar Gasto'}
            </button>
          </form>

          <div className="space-y-2">
            <div className="flex justify-between items-center px-1">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Últimos gastos ({gastos.length})
              </h3>
              <span className="text-xs font-mono font-bold text-rose-600">
                Total: C$ {totalGastosLista.toFixed(2)}
              </span>
            </div>

            {gastos.map((g) => (
              <div
                key={g.id}
                className="p-3 rounded-xl bg-white border border-slate-200 flex justify-between items-start text-xs"
              >
                <div>
                  <span className="inline-block px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold text-[10px]">
                    {g.categoria}
                  </span>
                  <p className="font-semibold text-slate-900 mt-1">{g.descripcion}</p>
                  <p className="text-slate-400">
                    {g.fecha} {g.comprobante ? `· Ref: ${g.comprobante}` : ''}
                  </p>
                </div>
                <span className="font-mono font-bold text-rose-600 text-sm">
                  -C$ {Number(g.monto).toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
            <h2 className="font-bold text-slate-900 text-sm">Generar Cierre de Caja</h2>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={tipoCierre}
                onChange={(e) => setTipoCierre(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
              >
                <option value="DIARIO">Cierre Diario</option>
                <option value="MENSUAL">Cierre Mensual</option>
              </select>
              <input
                type={tipoCierre === 'MENSUAL' ? 'month' : 'date'}
                value={tipoCierre === 'MENSUAL' ? periodoCierre.slice(0, 7) : periodoCierre}
                onChange={(e) => setPeriodoCierre(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>

            <button
              type="button"
              onClick={calcularCierre}
              disabled={calculando}
              className="w-full bg-blue-700 hover:bg-blue-800 text-white font-semibold py-2.5 rounded-xl text-xs transition"
            >
              {calculando ? 'Calculando...' : 'Calcular Ingresos, Gastos y Utilidad'}
            </button>

            <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div>
                <p className="text-[10px] text-slate-500">Ingresos</p>
                <p className="font-mono font-bold text-emerald-700 text-xs">
                  C$ {resumenCierre.ingresos.toFixed(2)}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-500">Gastos</p>
                <p className="font-mono font-bold text-rose-600 text-xs">
                  C$ {resumenCierre.gastos.toFixed(2)}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-500">Utilidad</p>
                <p className="font-mono font-bold text-slate-900 text-xs">
                  C$ {resumenCierre.utilidad.toFixed(2)}
                </p>
              </div>
            </div>

            {/* Desglose por método de pago */}
            <div className="grid grid-cols-3 gap-2 text-center bg-emerald-50/70 p-2.5 rounded-xl border border-emerald-200 text-[11px]">
              <div>
                <p className="text-emerald-700">Efectivo</p>
                <p className="font-mono font-bold text-emerald-900">
                  C$ {resumenCierre.efectivo.toFixed(2)}
                </p>
              </div>
              <div>
                <p className="text-emerald-700">Transfer.</p>
                <p className="font-mono font-bold text-emerald-900">
                  C$ {resumenCierre.transferencia.toFixed(2)}
                </p>
              </div>
              <div>
                <p className="text-emerald-700">Otro</p>
                <p className="font-mono font-bold text-emerald-900">
                  C$ {resumenCierre.otro.toFixed(2)}
                </p>
              </div>
            </div>

            {/* Detalle de los pagos incluidos */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-100 px-3 py-2 flex justify-between items-center text-[11px] font-bold text-slate-700">
                <span>Detalle de Pagos ({resumenCierre.pagos.length})</span>
                <span>C$ {resumenCierre.ingresos.toFixed(2)}</span>
              </div>
              <div className="max-h-48 overflow-y-auto divide-y divide-slate-100">
                {resumenCierre.pagos.length === 0 ? (
                  <p className="text-center text-xs text-slate-400 py-4">
                    Sin pagos en este período. Presiona calcular.
                  </p>
                ) : (
                  resumenCierre.pagos.map((p) => (
                    <div
                      key={p.id}
                      className="px-3 py-2 flex justify-between items-center text-[11px]"
                    >
                      <div>
                        <p className="font-semibold text-slate-800">
                          {p.numero_recibo} · {p.cliente}
                        </p>
                        <p className="text-slate-500">
                          {p.contrato} · Período {p.periodo} · {p.metodo_pago}
                        </p>
                      </div>
                      <span className="font-mono font-bold text-emerald-700">
                        C$ {Number(p.monto_pagado).toFixed(2)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <textarea
              rows={2}
              placeholder="Notas u observaciones del cierre (opcional)..."
              value={notasCierre}
              onChange={(e) => setNotasCierre(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
            />

            <button
              type="button"
              onClick={guardarCierre}
              disabled={guardando}
              className="w-full bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 text-white font-bold py-2.5 rounded-xl text-xs transition"
            >
              {guardando ? 'Guardando...' : 'Guardar Cierre en Historial'}
            </button>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1">
              Historial de cierres ({cierres.length})
            </h3>
            {cierres.map((c) => {
              const detalle = Array.isArray(c.detalle_pagos) ? c.detalle_pagos : [];
              const abierto = cierreAbiertoId === c.id;
              return (
                <div
                  key={c.id}
                  className="p-3 rounded-xl bg-white border border-slate-200 text-xs space-y-1.5"
                >
                  <div className="flex justify-between">
                    <span className="font-bold text-slate-900">
                      {c.tipo} · {c.periodo}
                    </span>
                    <span className="font-mono font-bold text-blue-700">
                      Utilidad: C$ {Number(c.utilidad).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-500 font-mono text-[11px]">
                    <span>Ing: C$ {Number(c.total_ingresos).toFixed(2)}</span>
                    <span>Gastos: C$ {Number(c.total_gastos).toFixed(2)}</span>
                  </div>
                  {c.notas && <p className="text-slate-500 italic">{c.notas}</p>}

                  {detalle.length > 0 && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setCierreAbiertoId(abierto ? null : c.id)}
                        className="text-[11px] font-semibold text-blue-700 hover:underline"
                      >
                        {abierto
                          ? 'Ocultar detalle de pagos ▲'
                          : `Ver detalle de pagos (${detalle.length}) ▼`}
                      </button>

                      {abierto && (
                        <div className="mt-2 bg-slate-50 border border-slate-200 rounded-lg divide-y divide-slate-200 max-h-40 overflow-y-auto">
                          {detalle.map((p, idx) => (
                            <div
                              key={p.id || idx}
                              className="px-2.5 py-1.5 flex justify-between items-center text-[11px]"
                            >
                              <div>
                                <p className="font-semibold text-slate-800">
                                  {p.numero_recibo} · {p.cliente}
                                </p>
                                <p className="text-slate-500">
                                  {p.contrato} · {p.metodo_pago}
                                </p>
                              </div>
                              <span className="font-mono font-bold text-emerald-700">
                                C$ {Number(p.monto_pagado).toFixed(2)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
