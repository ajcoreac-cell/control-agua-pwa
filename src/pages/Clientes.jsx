// src/pages/Clientes.jsx
import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../lib/supabaseClient';
import {
  descargarFacturaIndividual,
  verReciboPDF,
  descargarReporteClientePDF
} from '../utils/pdfFacturas';

export default function Clientes() {
  const [clientes, setClientes] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [clienteSel, setClienteSel] = useState(null);
  const [lecturas, setLecturas] = useState([]);
  const [pagos, setPagos] = useState([]);
  const [ajustes, setAjustes] = useState([]);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);

  const cargarClientes = async () => {
    const { data, error } = await supabase
      .from('clientes')
      .select(`
        id,
        codigo_contrato,
        nombre_completo,
        telefono,
        direccion,
        sector,
        medidores (id, numero_serie, marca)
      `)
      .order('codigo_contrato', { ascending: true });

    if (!error && data) setClientes(data);
  };

  useEffect(() => {
    cargarClientes();
  }, []);

  const abrirCliente = async (cliente) => {
    setClienteSel(cliente);
    setCargandoDetalle(true);

    const medidorIds = (cliente.medidores || []).map((m) => m.id);

    const [resLecturas, resPagos, resAjustes] = await Promise.all([
      medidorIds.length > 0
        ? supabase
            .from('lecturas')
            .select('*')
            .in('medidor_id', medidorIds)
            .order('periodo', { ascending: false })
        : Promise.resolve({ data: [] }),
      supabase
        .from('pagos')
        .select(`
          id,
          lectura_id,
          numero_recibo,
          monto_pagado,
          metodo_pago,
          notas,
          fecha_pago,
          lecturas (periodo, consumo_m3, monto_facturado)
        `)
        .eq('cliente_id', cliente.id)
        .order('fecha_pago', { ascending: false }),
      supabase
        .from('notas_ajuste')
        .select(`
          id,
          lectura_id,
          numero_nota,
          tipo,
          monto,
          motivo,
          creado_en
        `)
        .eq('cliente_id', cliente.id)
        .order('creado_en', { ascending: false })
    ]);

    setLecturas(resLecturas.data || []);
    setPagos(resPagos.data || []);
    setAjustes(resAjustes.data || []);
    setCargandoDetalle(false);
  };

  const clientesFiltrados = useMemo(() => {
    const q = busqueda.toLowerCase().trim();
    if (!q) return clientes;
    return clientes.filter(
      (c) =>
        (c.nombre_completo || '').toLowerCase().includes(q) ||
        (c.codigo_contrato || '').toLowerCase().includes(q) ||
        (c.sector || '').toLowerCase().includes(q)
    );
  }, [clientes, busqueda]);

  const resumen = useMemo(() => {
    const totalFacturado = lecturas.reduce((acc, l) => acc + Number(l.monto_facturado || 0), 0);
    const totalPagado = pagos.reduce((acc, p) => acc + Number(p.monto_pagado || 0), 0);
    const creditos = ajustes
      .filter((a) => a.tipo === 'CREDITO')
      .reduce((acc, a) => acc + Number(a.monto || 0), 0);
    const debitos = ajustes
      .filter((a) => a.tipo === 'DEBITO')
      .reduce((acc, a) => acc + Number(a.monto || 0), 0);
    return {
      totalFacturado,
      totalPagado,
      creditos,
      debitos,
      saldo: Math.max(0, totalFacturado - totalPagado)
    };
  }, [lecturas, pagos, ajustes]);

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 pb-10">
      <header className="bg-slate-900 text-white px-4 py-4 shadow-md sticky top-0 z-10">
        <div className="max-w-lg mx-auto flex justify-between items-center">
          <div>
            <h1 className="text-lg font-bold">Clientes e Historial</h1>
            <p className="text-xs text-slate-300">
              {clienteSel ? `Contrato ${clienteSel.codigo_contrato}` : `${clientes.length} clientes registrados`}
            </p>
          </div>
          {clienteSel && (
            <button
              onClick={() => setClienteSel(null)}
              className="text-sm bg-slate-700 hover:bg-slate-600 px-3 py-1.5 rounded-lg transition"
            >
              ← Volver
            </button>
          )}
        </div>
      </header>

      <main className="max-w-lg mx-auto p-4">
        {clienteSel ? (
          <div className="space-y-4">
            {/* Tarjeta principal del cliente */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 space-y-3">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {clienteSel.codigo_contrato} · Medidor {clienteSel.medidores?.[0]?.numero_serie || 'N/A'}
                </span>
                <h2 className="text-xl font-bold text-slate-900 mt-0.5">
                  {clienteSel.nombre_completo}
                </h2>
                <p className="text-xs text-slate-500">
                  {clienteSel.sector || ''} · {clienteSel.direccion || 'Sin dirección'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div>
                  <span className="text-slate-500 block">Facturado</span>
                  <span className="font-mono font-bold text-slate-900">
                    C$ {resumen.totalFacturado.toFixed(2)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Pagado</span>
                  <span className="font-mono font-bold text-emerald-700">
                    C$ {resumen.totalPagado.toFixed(2)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Créditos / Débitos</span>
                  <span className="font-mono font-semibold text-slate-700">
                    -C$ {resumen.creditos.toFixed(2)} / +C$ {resumen.debitos.toFixed(2)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Saldo Actual</span>
                  <span className="font-mono font-bold text-rose-600">
                    C$ {resumen.saldo.toFixed(2)}
                  </span>
                </div>
              </div>

              <button
                onClick={() =>
                  descargarReporteClientePDF(clienteSel, lecturas, pagos, ajustes)
                }
                disabled={cargandoDetalle}
                className="w-full bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 text-white font-semibold py-2.5 rounded-xl text-sm shadow-sm transition"
              >
                Descargar Reporte Histórico (PDF)
              </button>
            </div>

            {cargandoDetalle ? (
              <p className="text-center text-sm text-slate-500 py-6">Cargando historial...</p>
            ) : (
              <>
                {/* 1. Lecturas */}
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1">
                    Lecturas ({lecturas.length})
                  </h3>
                  {lecturas.map((l) => {
                    const ajustesLectura = ajustes.filter((a) => a.lectura_id === l.id);
                    return (
                      <div
                        key={l.id}
                        className="p-3.5 rounded-xl bg-white border border-slate-200 shadow-sm space-y-2"
                      >
                        <div className="flex justify-between items-start">
                          <div>
                            <p className="font-bold text-slate-900 text-sm">
                              Período {l.periodo}
                            </p>
                            <p className="text-xs text-slate-500">
                              Fecha: {l.fecha_lectura || 'N/A'} · Consumo: {l.consumo_m3} m³
                            </p>
                          </div>
                          <div className="text-right">
                            <span className="font-mono font-bold text-slate-900 text-sm block">
                              C$ {Number(l.monto_facturado).toFixed(2)}
                            </span>
                            <span
                              className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded-full ${
                                l.estado_pago === 'PAGADO'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : l.estado_pago === 'PARCIAL'
                                  ? 'bg-amber-100 text-amber-700'
                                  : 'bg-rose-100 text-rose-700'
                              }`}
                            >
                              {l.estado_pago}
                            </span>
                          </div>
                        </div>

                        {ajustesLectura.length > 0 && (
                          <div className="bg-slate-50 border border-slate-200 rounded-lg p-2 space-y-1 text-[11px]">
                            {ajustesLectura.map((a) => (
                              <div key={a.id} className="flex justify-between">
                                <span
                                  className={
                                    a.tipo === 'CREDITO'
                                      ? 'text-emerald-700 font-semibold'
                                      : 'text-rose-700 font-semibold'
                                  }
                                >
                                  {a.numero_nota} ({a.tipo}): {a.motivo}
                                </span>
                                <span className="font-mono font-bold">
                                  {a.tipo === 'CREDITO' ? '-' : '+'}C$ {Number(a.monto).toFixed(2)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        <button
                          onClick={() =>
                            descargarFacturaIndividual({
                              ...l,
                              ajustes: ajustesLectura,
                              nombre_completo: clienteSel.nombre_completo,
                              codigo_contrato: clienteSel.codigo_contrato,
                              direccion: clienteSel.direccion,
                              sector: clienteSel.sector,
                              numero_serie: clienteSel.medidores?.[0]?.numero_serie || 'N/A'
                            })
                          }
                          className="w-full bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold py-1.5 rounded-lg text-xs transition"
                        >
                          Descargar Factura PDF
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* 2. Pagos */}
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1">
                    Pagos y Recibos ({pagos.length})
                  </h3>
                  {pagos.length === 0 ? (
                    <p className="text-xs text-slate-500 px-1">Sin pagos registrados.</p>
                  ) : (
                    pagos.map((p) => {
                      const ajustesLectura = ajustes.filter((a) => a.lectura_id === p.lectura_id);
                      return (
                        <div
                          key={p.id}
                          className="p-3.5 rounded-xl bg-white border border-slate-200 shadow-sm flex justify-between items-center text-xs"
                        >
                          <div>
                            <p className="font-mono font-bold text-emerald-700">
                              {p.numero_recibo}
                            </p>
                            <p className="text-slate-600">
                              Período {p.lecturas?.periodo || 'N/A'} · {p.metodo_pago}
                            </p>
                            <p className="text-slate-400">
                              {p.fecha_pago ? new Date(p.fecha_pago).toLocaleString('es-NI') : ''}
                            </p>
                          </div>
                          <div className="text-right space-y-1">
                            <p className="font-mono font-bold text-sm text-slate-900">
                              C$ {Number(p.monto_pagado).toFixed(2)}
                            </p>
                            <button
                              onClick={() =>
                                verReciboPDF({
                                  numeroRecibo: p.numero_recibo,
                                  fecha: p.fecha_pago
                                    ? new Date(p.fecha_pago).toLocaleString('es-NI')
                                    : '',
                                  cliente: clienteSel.nombre_completo,
                                  contrato: clienteSel.codigo_contrato,
                                  periodo: p.lecturas?.periodo || 'N/A',
                                  consumo: p.lecturas?.consumo_m3 ?? 0,
                                  montoPagado: Number(p.monto_pagado),
                                  metodoPago: p.metodo_pago,
                                  notas: p.notas || '',
                                  ajustes: ajustesLectura
                                })
                              }
                              className="bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-2.5 py-1 rounded-lg font-semibold transition"
                            >
                              Ver Recibo
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* 3. Ajustes (Notas de Débito / Crédito) */}
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1">
                    Ajustes — Notas de Débito / Crédito ({ajustes.length})
                  </h3>
                  {ajustes.length === 0 ? (
                    <p className="text-xs text-slate-500 px-1">Sin ajustes aplicados.</p>
                  ) : (
                    ajustes.map((a) => (
                      <div
                        key={a.id}
                        className="p-3 rounded-xl bg-white border border-slate-200 shadow-sm flex justify-between items-start text-xs"
                      >
                        <div>
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full font-bold ${
                              a.tipo === 'CREDITO'
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {a.numero_nota} ({a.tipo})
                          </span>
                          <p className="text-slate-700 mt-1">{a.motivo}</p>
                          <p className="text-slate-400">
                            {a.creado_en ? new Date(a.creado_en).toLocaleDateString('es-NI') : ''}
                          </p>
                        </div>
                        <span className="font-mono font-bold text-sm text-slate-900">
                          {a.tipo === 'CREDITO' ? '-' : '+'}C$ {Number(a.monto).toFixed(2)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <input
              type="text"
              placeholder="Buscar por nombre, contrato o sector..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-slate-300 shadow-sm bg-white focus:outline-none focus:ring-2 focus:ring-slate-500"
            />

            <div className="space-y-2.5">
              {clientesFiltrados.map((c) => (
                <button
                  key={c.id}
                  onClick={() => abrirCliente(c)}
                  className="w-full text-left p-4 rounded-xl border border-slate-200 bg-white shadow-sm hover:border-slate-400 active:scale-[0.99] transition flex justify-between items-center"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{c.nombre_completo}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      <span className="font-mono font-semibold">{c.codigo_contrato}</span> · {c.sector || 'Sin sector'}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-blue-700">Ver historial →</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
