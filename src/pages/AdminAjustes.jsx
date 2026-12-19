// src/pages/AdminAjustes.jsx
import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../lib/supabaseClient';

export default function AdminAjustes() {
  const [tab, setTab] = useState('tarifas'); // 'tarifas' | 'notas'

  // Estado Tarifario
  const [tarifa, setTarifa] = useState({
    cargo_fijo: 50,
    tramo1_limite: 10,
    tramo1_precio: 15,
    tramo2_limite: 20,
    tramo2_precio: 22,
    tramo3_precio: 30
  });
  const [guardandoTarifa, setGuardandoTarifa] = useState(false);
  const [msgTarifa, setMsgTarifa] = useState(null);

  // Estado Notas Débito / Crédito
  const [lecturas, setLecturas] = useState([]);
  const [notas, setNotas] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [lecturaSel, setLecturaSel] = useState(null);
  const [tipoNota, setTipoNota] = useState('CREDITO');
  const [montoNota, setMontoNota] = useState('');
  const [motivoNota, setMotivoNota] = useState('');
  const [guardandoNota, setGuardandoNota] = useState(false);
  const [msgNota, setMsgNota] = useState(null);

  const cargarTarifa = async () => {
    const { data } = await supabase
      .from('tarifas')
      .select('*')
      .eq('id', 1)
      .single();
    if (data) setTarifa(data);
  };

  const cargarDatosNotas = async () => {
    const [{ data: lecs }, { data: histNotas }] = await Promise.all([
      supabase
        .from('lecturas')
        .select(`
          id,
          periodo,
          monto_facturado,
          estado_pago,
          medidores (
            clientes (id, codigo_contrato, nombre_completo)
          ),
          pagos (monto_pagado)
        `)
        .order('periodo', { ascending: false })
        .limit(150),
      supabase
        .from('notas_ajuste')
        .select(`
          id,
          numero_nota,
          tipo,
          monto,
          motivo,
          creado_en,
          clientes (codigo_contrato, nombre_completo),
          lecturas (periodo)
        `)
        .order('creado_en', { ascending: false })
        .limit(50)
    ]);

    if (lecs) setLecturas(lecs);
    if (histNotas) setNotas(histNotas);
  };

  useEffect(() => {
    cargarTarifa();
    cargarDatosNotas();
  }, []);

  const guardarTarifa = async (e) => {
    e.preventDefault();
    setGuardandoTarifa(true);
    setMsgTarifa(null);

    const payload = {
      id: 1,
      cargo_fijo: Number(tarifa.cargo_fijo),
      tramo1_limite: Number(tarifa.tramo1_limite),
      tramo1_precio: Number(tarifa.tramo1_precio),
      tramo2_limite: Number(tarifa.tramo2_limite),
      tramo2_precio: Number(tarifa.tramo2_precio),
      tramo3_precio: Number(tarifa.tramo3_precio),
      actualizado_en: new Date().toISOString()
    };

    const { error } = await supabase.from('tarifas').upsert([payload]);
    setGuardandoTarifa(false);

    if (error) {
      setMsgTarifa({ tipo: 'error', texto: `Error al guardar: ${error.message}` });
    } else {
      setMsgTarifa({ tipo: 'ok', texto: 'Tarifario actualizado correctamente.' });
    }
  };

  const lecturasFiltradas = useMemo(() => {
    const q = busqueda.toLowerCase().trim();
    if (!q) return lecturas.slice(0, 20);
    return lecturas
      .filter((l) => {
        const c = l.medidores?.clientes;
        return (
          (c?.nombre_completo || '').toLowerCase().includes(q) ||
          (c?.codigo_contrato || '').toLowerCase().includes(q) ||
          (l.periodo || '').includes(q)
        );
      })
      .slice(0, 20);
  }, [lecturas, busqueda]);

  const handleCrearNota = async (e) => {
    e.preventDefault();
    if (!lecturaSel) return;

    const monto = parseFloat(montoNota);
    if (isNaN(monto) || monto <= 0) {
      setMsgNota({ tipo: 'error', texto: 'Ingresa un monto válido mayor a 0.' });
      return;
    }
    if (!motivoNota.trim()) {
      setMsgNota({ tipo: 'error', texto: 'Indica el motivo del ajuste.' });
      return;
    }

    setGuardandoNota(true);
    setMsgNota(null);

    const cliente = lecturaSel.medidores?.clientes;
    const prefijo = tipoNota === 'DEBITO' ? 'ND' : 'NC';
    const numeroNota = `${prefijo}-${Date.now().toString().slice(-6)}`;

    // 1. Insertar la nota de débito/crédito
    const { error: errNota } = await supabase.from('notas_ajuste').insert([
      {
        lectura_id: lecturaSel.id,
        cliente_id: cliente?.id,
        tipo: tipoNota,
        monto,
        motivo: motivoNota.trim(),
        numero_nota: numeroNota
      }
    ]);

    if (errNota) {
      setGuardandoNota(false);
      setMsgNota({ tipo: 'error', texto: `Error al crear nota: ${errNota.message}` });
      return;
    }

    // 2. Actualizar monto_facturado y estado_pago de la lectura
    const facturadoActual = Number(lecturaSel.monto_facturado);
    const nuevoMonto =
      tipoNota === 'DEBITO'
        ? Number((facturadoActual + monto).toFixed(2))
        : Math.max(0, Number((facturadoActual - monto).toFixed(2)));

    const totalPagado = (lecturaSel.pagos || []).reduce(
      (acc, p) => acc + Number(p.monto_pagado),
      0
    );

    let nuevoEstado = 'PENDIENTE';
    if (totalPagado >= nuevoMonto) nuevoEstado = 'PAGADO';
    else if (totalPagado > 0) nuevoEstado = 'PARCIAL';

    const { error: errUpd } = await supabase
      .from('lecturas')
      .update({
        monto_facturado: nuevoMonto,
        estado_pago: nuevoEstado
      })
      .eq('id', lecturaSel.id);

    setGuardandoNota(false);

    if (errUpd) {
      setMsgNota({
        tipo: 'error',
        texto: `Nota ${numeroNota} creada, pero no se actualizó la factura: ${errUpd.message}`
      });
      return;
    }

    setMsgNota({
      tipo: 'ok',
      texto: `Nota ${numeroNota} (${tipoNota}) aplicada. Nuevo total de factura: C$ ${nuevoMonto.toFixed(2)}`
    });
    setLecturaSel(null);
    setMontoNota('');
    setMotivoNota('');
    await cargarDatosNotas();
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 pb-10">
      <header className="bg-slate-900 text-white px-4 py-4 shadow-md sticky top-0 z-10">
        <div className="max-w-lg mx-auto">
          <h1 className="text-lg font-bold">Panel de Administración</h1>
          <p className="text-xs text-slate-300">Tarifario y Notas de Débito / Crédito</p>
        </div>
      </header>

      <main className="max-w-lg mx-auto p-4 space-y-4">
        <div className="grid grid-cols-2 bg-slate-200 p-1 rounded-xl">
          <button
            onClick={() => setTab('tarifas')}
            className={`py-2 text-xs font-bold rounded-lg transition ${
              tab === 'tarifas' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Tarifario
          </button>
          <button
            onClick={() => setTab('notas')}
            className={`py-2 text-xs font-bold rounded-lg transition ${
              tab === 'notas' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Notas Déb / Créd
          </button>
        </div>

        {tab === 'tarifas' ? (
          <form
            onSubmit={guardarTarifa}
            className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-4"
          >
            <h2 className="font-bold text-slate-900">Configuración de Tarifas (C$)</h2>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Cargo Fijo Base (C$ / mes)
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={tarifa.cargo_fijo}
                onChange={(e) => setTarifa({ ...tarifa, cargo_fijo: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 font-mono"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Tramo 1 hasta (m³)
                </label>
                <input
                  type="number"
                  step="1"
                  required
                  value={tarifa.tramo1_limite}
                  onChange={(e) => setTarifa({ ...tarifa, tramo1_limite: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Precio Tramo 1 (C$/m³)
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={tarifa.tramo1_precio}
                  onChange={(e) => setTarifa({ ...tarifa, tramo1_precio: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Tramo 2 hasta (m³)
                </label>
                <input
                  type="number"
                  step="1"
                  required
                  value={tarifa.tramo2_limite}
                  onChange={(e) => setTarifa({ ...tarifa, tramo2_limite: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Precio Tramo 2 (C$/m³)
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={tarifa.tramo2_precio}
                  onChange={(e) => setTarifa({ ...tarifa, tramo2_precio: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Precio Tramo 3 (Exceso, C$/m³)
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={tarifa.tramo3_precio}
                onChange={(e) => setTarifa({ ...tarifa, tramo3_precio: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 font-mono"
              />
            </div>

            {msgTarifa && (
              <div
                className={`p-3 rounded-xl text-xs font-medium ${
                  msgTarifa.tipo === 'ok'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-red-50 text-red-700 border border-red-200'
                }`}
              >
                {msgTarifa.texto}
              </div>
            )}

            <button
              type="submit"
              disabled={guardandoTarifa}
              className="w-full bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white font-bold py-3 rounded-xl transition"
            >
              {guardandoTarifa ? 'Guardando...' : 'Guardar Tarifario'}
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            {lecturaSel ? (
              <form
                onSubmit={handleCrearNota}
                className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-4"
              >
                <div className="flex justify-between items-start border-b border-slate-100 pb-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-500">
                      {lecturaSel.medidores?.clientes?.codigo_contrato} · {lecturaSel.periodo}
                    </p>
                    <h3 className="font-bold text-slate-900">
                      {lecturaSel.medidores?.clientes?.nombre_completo}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Facturado actual: C$ {Number(lecturaSel.monto_facturado).toFixed(2)} ({lecturaSel.estado_pago})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLecturaSel(null)}
                    className="text-xs text-slate-500 underline"
                  >
                    Cambiar
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Tipo de Nota
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setTipoNota('CREDITO')}
                      className={`py-2.5 rounded-xl text-xs font-bold border transition ${
                        tipoNota === 'CREDITO'
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-700'
                          : 'bg-white border-slate-200 text-slate-500'
                      }`}
                    >
                      Nota de Crédito (-)
                    </button>
                    <button
                      type="button"
                      onClick={() => setTipoNota('DEBITO')}
                      className={`py-2.5 rounded-xl text-xs font-bold border transition ${
                        tipoNota === 'DEBITO'
                          ? 'bg-rose-50 border-rose-500 text-rose-700'
                          : 'bg-white border-slate-200 text-slate-500'
                      }`}
                    >
                      Nota de Débito (+)
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Monto del ajuste (C$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={montoNota}
                    onChange={(e) => setMontoNota(e.target.value)}
                    className="w-full text-xl font-mono font-bold px-3 py-2.5 rounded-xl border border-slate-300"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Motivo
                  </label>
                  <textarea
                    rows={2}
                    required
                    placeholder="Ej: Ajuste por fuga reparada, multa por reconexión..."
                    value={motivoNota}
                    onChange={(e) => setMotivoNota(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>

                {msgNota && (
                  <div
                    className={`p-3 rounded-xl text-xs font-medium ${
                      msgNota.tipo === 'ok'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-red-50 text-red-700 border border-red-200'
                    }`}
                  >
                    {msgNota.texto}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={guardandoNota}
                  className="w-full bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white font-bold py-3 rounded-xl transition"
                >
                  {guardandoNota ? 'Aplicando...' : `Aplicar Nota de ${tipoNota === 'DEBITO' ? 'Débito' : 'Crédito'}`}
                </button>
              </form>
            ) : (
              <>
                {msgNota && (
                  <div
                    className={`p-3 rounded-xl text-xs font-medium ${
                      msgNota.tipo === 'ok'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-red-50 text-red-700 border border-red-200'
                    }`}
                  >
                    {msgNota.texto}
                  </div>
                )}

                <input
                  type="text"
                  placeholder="Buscar factura por nombre, contrato o período..."
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 bg-white shadow-sm text-sm"
                />

                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {lecturasFiltradas.map((l) => (
                    <button
                      key={l.id}
                      onClick={() => {
                        setLecturaSel(l);
                        setMsgNota(null);
                      }}
                      className="w-full text-left p-3 rounded-xl bg-white border border-slate-200 hover:border-slate-400 flex justify-between items-center text-sm"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">
                          {l.medidores?.clientes?.nombre_completo}
                        </p>
                        <p className="text-xs text-slate-500">
                          {l.medidores?.clientes?.codigo_contrato} · Período {l.periodo} · {l.estado_pago}
                        </p>
                      </div>
                      <span className="font-mono font-bold text-slate-800">
                        C$ {Number(l.monto_facturado).toFixed(2)}
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}

            {/* Historial de notas */}
            <div className="space-y-2 pt-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1">
                Últimas notas emitidas ({notas.length})
              </h3>
              {notas.map((n) => (
                <div
                  key={n.id}
                  className="p-3 rounded-xl bg-white border border-slate-200 flex justify-between items-start text-xs"
                >
                  <div>
                    <span
                      className={`inline-block px-2 py-0.5 rounded-full font-bold mr-1.5 ${
                        n.tipo === 'DEBITO'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      {n.numero_nota} ({n.tipo})
                    </span>
                    <p className="font-semibold text-slate-800 mt-1">
                      {n.clientes?.nombre_completo} ({n.clientes?.codigo_contrato})
                    </p>
                    <p className="text-slate-500">{n.motivo}</p>
                  </div>
                  <span className="font-mono font-bold text-sm text-slate-900">
                    {n.tipo === 'DEBITO' ? '+' : '-'}C$ {Number(n.monto).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
