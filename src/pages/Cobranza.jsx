// src/pages/Cobranza.jsx
import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../lib/supabaseClient';
import {
  descargarTodasLasFacturas,
  verReciboPDF,
  descargarReciboPDF
} from '../utils/pdfFacturas';

export default function Cobranza() {
  const [modo, setModo] = useState('pendientes'); // 'pendientes' | 'recibos'
  const [lecturas, setLecturas] = useState([]);
  const [recibos, setRecibos] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [clienteSeleccionado, setClienteSeleccionado] = useState(null);
  const [facturaSeleccionada, setFacturaSeleccionada] = useState(null);
  const [montoPago, setMontoPago] = useState('');
  const [metodoPago, setMetodoPago] = useState('EFECTIVO');
  const [notas, setNotas] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState(null);
  const [reciboGenerado, setReciboGenerado] = useState(null);

  const cargarPendientes = async () => {
    const { data, error } = await supabase
      .from('lecturas')
      .select(`
        id,
        periodo,
        fecha_lectura,
        lectura_anterior,
        lectura_actual,
        consumo_m3,
        monto_facturado,
        estado_pago,
        observacion,
        medidores (
          numero_serie,
          clientes (id, codigo_contrato, nombre_completo, direccion, sector)
        ),
        pagos (monto_pagado)
      `)
      .in('estado_pago', ['PENDIENTE', 'PARCIAL'])
      .order('periodo', { ascending: true });

    if (!error && data) {
      const conSaldo = data.map((l) => {
        const totalPagado = (l.pagos || []).reduce((acc, p) => acc + Number(p.monto_pagado), 0);
        const saldoPendiente = Math.max(0, Number(l.monto_facturado) - totalPagado);
        return {
          ...l,
          total_pagado: totalPagado,
          saldo_pendiente: Number(saldoPendiente.toFixed(2))
        };
      });
      setLecturas(conSaldo);
    }
  };

  const cargarRecibos = async () => {
    const { data, error } = await supabase
      .from('pagos')
      .select(`
        id,
        numero_recibo,
        monto_pagado,
        metodo_pago,
        notas,
        fecha_pago,
        lecturas (
          periodo,
          consumo_m3,
          monto_facturado
        ),
        clientes (
          codigo_contrato,
          nombre_completo
        )
      `)
      .order('fecha_pago', { ascending: false })
      .limit(100);

    if (!error && data) {
      setRecibos(data);
    }
  };

  useEffect(() => {
    cargarPendientes();
    cargarRecibos();
  }, []);

  // Agrupar las lecturas pendientes por número de contrato
  const clientesAgrupados = useMemo(() => {
    const mapa = new Map();

    lecturas.forEach((l) => {
      const cliente = l.medidores?.clientes;
      const contrato = cliente?.codigo_contrato || 'SIN-CONTRATO';

      if (!mapa.has(contrato)) {
        mapa.set(contrato, {
          id: cliente?.id,
          codigo_contrato: contrato,
          nombre_completo: cliente?.nombre_completo || 'Sin nombre',
          direccion: cliente?.direccion || '',
          sector: cliente?.sector || '',
          numero_serie: l.medidores?.numero_serie || 'N/A',
          saldo_total: 0,
          facturas: []
        });
      }

      const grupo = mapa.get(contrato);
      grupo.facturas.push(l);
      grupo.saldo_total = Number((grupo.saldo_total + l.saldo_pendiente).toFixed(2));
    });

    return Array.from(mapa.values()).sort((a, b) =>
      a.codigo_contrato.localeCompare(b.codigo_contrato)
    );
  }, [lecturas]);

  const clientesFiltrados = useMemo(() => {
    const q = busqueda.toLowerCase().trim();
    if (!q) return clientesAgrupados;
    return clientesAgrupados.filter(
      (c) =>
        c.nombre_completo.toLowerCase().includes(q) ||
        c.codigo_contrato.toLowerCase().includes(q) ||
        c.numero_serie.toLowerCase().includes(q)
    );
  }, [clientesAgrupados, busqueda]);

  const recibosFiltrados = useMemo(() => {
    const q = busqueda.toLowerCase().trim();
    if (!q) return recibos;
    return recibos.filter(
      (r) =>
        (r.numero_recibo || '').toLowerCase().includes(q) ||
        (r.clientes?.nombre_completo || '').toLowerCase().includes(q) ||
        (r.clientes?.codigo_contrato || '').toLowerCase().includes(q) ||
        (r.lecturas?.periodo || '').toLowerCase().includes(q)
    );
  }, [recibos, busqueda]);

  const clienteActual = useMemo(() => {
    if (!clienteSeleccionado) return null;
    return (
      clientesAgrupados.find(
        (c) => c.codigo_contrato === clienteSeleccionado.codigo_contrato
      ) || null
    );
  }, [clientesAgrupados, clienteSeleccionado]);

  const formatearReciboDesdeBD = (r) => ({
    numeroRecibo: r.numero_recibo,
    fecha: r.fecha_pago ? new Date(r.fecha_pago).toLocaleString('es-NI') : '',
    cliente: r.clientes?.nombre_completo || 'N/A',
    contrato: r.clientes?.codigo_contrato || 'N/A',
    periodo: r.lecturas?.periodo || 'N/A',
    consumo: r.lecturas?.consumo_m3 ?? 0,
    montoPagado: Number(r.monto_pagado),
    metodoPago: r.metodo_pago,
    notas: r.notas || ''
  });

  const handleSeleccionarFactura = (factura) => {
    setFacturaSeleccionada(factura);
    setMontoPago(factura.saldo_pendiente.toFixed(2));
    setMetodoPago('EFECTIVO');
    setNotas('');
    setMensaje(null);
  };

  const handleDescargarLote = () => {
    const facturasParaPdf = clientesFiltrados.flatMap((c) => c.facturas);
    const formateadas = facturasParaPdf.map((l) => ({
      periodo: l.periodo,
      fecha_lectura: l.fecha_lectura || '',
      lectura_anterior: l.lectura_anterior,
      lectura_actual: l.lectura_actual,
      consumo_m3: l.consumo_m3,
      monto_facturado: l.monto_facturado,
      estado_pago: l.estado_pago,
      observacion: l.observacion || '',
      nombre_completo: l.medidores?.clientes?.nombre_completo,
      codigo_contrato: l.medidores?.clientes?.codigo_contrato,
      direccion: l.medidores?.clientes?.direccion,
      sector: l.medidores?.clientes?.sector,
      numero_serie: l.medidores?.numero_serie
    }));
    descargarTodasLasFacturas(formateadas);
  };

  const handleCobrar = async (e) => {
    e.preventDefault();
    if (!facturaSeleccionada) return;

    const monto = parseFloat(montoPago);
    if (isNaN(monto) || monto <= 0) {
      setMensaje({ tipo: 'error', texto: 'Ingresa un monto válido mayor a 0.' });
      return;
    }
    if (monto > facturaSeleccionada.saldo_pendiente) {
      setMensaje({
        tipo: 'error',
        texto: `El monto supera el saldo pendiente (C$ ${facturaSeleccionada.saldo_pendiente.toFixed(2)}).`
      });
      return;
    }

    setGuardando(true);
    setMensaje(null);

    const numeroRecibo = `REC-${Date.now().toString().slice(-6)}`;
    const cliente = facturaSeleccionada.medidores?.clientes;

    const { error: errorPago } = await supabase.from('pagos').insert([
      {
        lectura_id: facturaSeleccionada.id,
        cliente_id: cliente?.id,
        numero_recibo: numeroRecibo,
        monto_pagado: monto,
        metodo_pago: metodoPago,
        notas: notas.trim() || null
      }
    ]);

    if (errorPago) {
      setGuardando(false);
      setMensaje({ tipo: 'error', texto: `Error al registrar pago: ${errorPago.message}` });
      return;
    }

    const nuevoSaldo = Number((facturaSeleccionada.saldo_pendiente - monto).toFixed(2));
    const nuevoEstado = nuevoSaldo <= 0 ? 'PAGADO' : 'PARCIAL';

    const { error: errorUpdate } = await supabase
      .from('lecturas')
      .update({ estado_pago: nuevoEstado })
      .eq('id', facturaSeleccionada.id);

    setGuardando(false);

    if (errorUpdate) {
      setMensaje({
        tipo: 'error',
        texto: `Pago guardado, pero no se actualizó el estado: ${errorUpdate.message}`
      });
      return;
    }

    const datosRecibo = {
      numeroRecibo,
      fecha: new Date().toLocaleString('es-NI'),
      cliente: cliente?.nombre_completo,
      contrato: cliente?.codigo_contrato,
      periodo: facturaSeleccionada.periodo,
      consumo: facturaSeleccionada.consumo_m3,
      montoPagado: monto,
      saldoRestante: nuevoSaldo,
      metodoPago,
      notas: notas.trim() || ''
    };

    setReciboGenerado(datosRecibo);
    setFacturaSeleccionada(null);
    await Promise.all([cargarPendientes(), cargarRecibos()]);
  };

  const handleVolver = () => {
    if (reciboGenerado) {
      setReciboGenerado(null);
      if (!clienteActual) setClienteSeleccionado(null);
    } else if (facturaSeleccionada) {
      setFacturaSeleccionada(null);
      setMensaje(null);
    } else if (clienteSeleccionado) {
      setClienteSeleccionado(null);
    }
  };

  const totalFacturasFiltradas = clientesFiltrados.reduce(
    (acc, c) => acc + c.facturas.length,
    0
  );

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 pb-10">
      <header className="bg-emerald-700 text-white px-4 py-4 shadow-md sticky top-0 z-10">
        <div className="max-w-lg mx-auto flex justify-between items-center">
          <div>
            <h1 className="text-lg font-bold">Cobranza y Recibos</h1>
            <p className="text-xs text-emerald-100">
              {reciboGenerado && 'Comprobante generado'}
              {!reciboGenerado && facturaSeleccionada && `Cobro período ${facturaSeleccionada.periodo}`}
              {!reciboGenerado && !facturaSeleccionada && clienteSeleccionado && `Contrato ${clienteSeleccionado.codigo_contrato}`}
              {!reciboGenerado && !facturaSeleccionada && !clienteSeleccionado && (modo === 'pendientes' ? 'Clientes con saldo pendiente' : 'Historial de recibos para reimprimir')}
            </p>
          </div>
          {(clienteSeleccionado || facturaSeleccionada || reciboGenerado) && (
            <button
              onClick={handleVolver}
              className="text-sm bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 rounded-lg transition"
            >
              ← Volver
            </button>
          )}
        </div>
      </header>

      <main className="max-w-lg mx-auto p-4">
        {reciboGenerado ? (
          /* VISTA 4: Pago registrado -> Ver PDF o Descargar PDF */
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 space-y-4">
            <div className="text-center border-b border-dashed border-slate-300 pb-4">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-600">
                ¡Pago registrado con éxito!
              </p>
              <h2 className="text-2xl font-mono font-bold text-slate-900 mt-1">
                {reciboGenerado.numeroRecibo}
              </h2>
              <p className="text-xs text-slate-500 mt-1">{reciboGenerado.fecha}</p>
            </div>

            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Cliente:</span>
                <span className="font-semibold text-right">{reciboGenerado.cliente}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Contrato:</span>
                <span className="font-mono">{reciboGenerado.contrato}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Período:</span>
                <span>{reciboGenerado.periodo}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Método:</span>
                <span>{reciboGenerado.metodoPago}</span>
              </div>
            </div>

            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-1">
              <div className="flex justify-between text-base font-bold text-emerald-800">
                <span>Monto Pagado:</span>
                <span>C$ {reciboGenerado.montoPagado.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-xs text-emerald-700">
                <span>Saldo Restante (este mes):</span>
                <span>C$ {reciboGenerado.saldoRestante.toFixed(2)}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                onClick={() => verReciboPDF(reciboGenerado)}
                className="bg-blue-700 hover:bg-blue-800 text-white font-semibold py-3 rounded-xl text-sm transition"
              >
                Ver PDF
              </button>
              <button
                onClick={() => descargarReciboPDF(reciboGenerado)}
                className="bg-slate-800 hover:bg-slate-900 text-white font-semibold py-3 rounded-xl text-sm transition"
              >
                Descargar PDF
              </button>
            </div>

            <button
              onClick={() => {
                setReciboGenerado(null);
                if (!clienteActual) setClienteSeleccionado(null);
              }}
              className="w-full bg-emerald-700 hover:bg-emerald-800 text-white font-semibold py-3 rounded-xl text-sm transition"
            >
              {clienteActual ? 'Ver otras facturas del cliente' : 'Volver a Cobranza'}
            </button>
          </div>
        ) : facturaSeleccionada ? (
          /* VISTA 3: Formulario de cobro */
          <form
            onSubmit={handleCobrar}
            className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-5"
          >
            <div className="border-b border-slate-100 pb-4">
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-600">
                {facturaSeleccionada.medidores?.clientes?.codigo_contrato} · Período{' '}
                {facturaSeleccionada.periodo}
              </span>
              <h2 className="text-xl font-bold text-slate-900 mt-1">
                {facturaSeleccionada.medidores?.clientes?.nombre_completo}
              </h2>
              <p className="text-sm text-slate-500">
                Consumo: {facturaSeleccionada.consumo_m3} m³
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200 text-sm">
              <div>
                <p className="text-xs text-slate-500">Total Facturado</p>
                <p className="font-mono font-bold text-slate-800">
                  C$ {Number(facturaSeleccionada.monto_facturado).toFixed(2)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500">Saldo Pendiente</p>
                <p className="font-mono font-bold text-emerald-700">
                  C$ {facturaSeleccionada.saldo_pendiente.toFixed(2)}
                </p>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Monto a Cobrar (C$)
              </label>
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                required
                value={montoPago}
                onChange={(e) => setMontoPago(e.target.value)}
                className="w-full text-2xl font-mono font-bold px-4 py-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Método de Pago
              </label>
              <select
                value={metodoPago}
                onChange={(e) => setMetodoPago(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="EFECTIVO">Efectivo</option>
                <option value="TRANSFERENCIA">Transferencia</option>
                <option value="OTRO">Otro</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Notas (opcional)
              </label>
              <textarea
                rows={2}
                placeholder="Ej: Pagado por familiar, referencia bancaria..."
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
              />
            </div>

            {mensaje && (
              <div className="p-3 rounded-xl text-sm font-medium bg-red-50 text-red-700 border border-red-200">
                {mensaje.texto}
              </div>
            )}

            <button
              type="submit"
              disabled={guardando}
              className="w-full bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 text-white font-bold py-3.5 rounded-xl shadow transition text-base"
            >
              {guardando ? 'Registrando...' : 'Registrar Pago'}
            </button>
          </form>
        ) : clienteActual ? (
          /* VISTA 2: Facturas pendientes del cliente seleccionado */
          <div className="space-y-4">
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4">
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-emerald-600">
                    {clienteActual.codigo_contrato} · Medidor {clienteActual.numero_serie}
                  </span>
                  <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                    {clienteActual.nombre_completo}
                  </h2>
                  <p className="text-xs text-slate-500">{clienteActual.sector || clienteActual.direccion}</p>
                </div>
                <div className="text-right">
                  <span className="text-[11px] text-slate-400 block">Deuda Total</span>
                  <span className="font-mono font-bold text-lg text-rose-600">
                    C$ {clienteActual.saldo_total.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>

            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1">
              Facturas pendientes ({clienteActual.facturas.length})
            </h3>

            <div className="space-y-2.5">
              {clienteActual.facturas.map((l) => (
                <button
                  key={l.id}
                  onClick={() => handleSeleccionarFactura(l)}
                  className="w-full text-left p-4 rounded-xl border border-slate-200 bg-white shadow-sm hover:border-emerald-400 active:scale-[0.99] transition flex justify-between items-center"
                >
                  <div>
                    <p className="font-bold text-slate-900">Período {l.periodo}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Consumo: {l.consumo_m3} m³ · Facturado: C$ {Number(l.monto_facturado).toFixed(2)}
                    </p>
                    <span
                      className={`inline-block mt-1.5 px-2 py-0.5 text-[11px] font-semibold rounded-full ${
                        l.estado_pago === 'PARCIAL'
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {l.estado_pago}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-slate-400 block">Pendiente</span>
                    <span className="font-mono font-bold text-emerald-700">
                      C$ {l.saldo_pendiente.toFixed(2)}
                    </span>
                    <span className="text-[11px] font-semibold text-emerald-600 block mt-0.5">
                      Cobrar →
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          /* VISTA 1: Selector Pendientes / Recibos (Reimprimir) */
          <div className="space-y-4">
            <div className="grid grid-cols-2 bg-slate-200 p-1 rounded-xl">
              <button
                onClick={() => {
                  setModo('pendientes');
                  setBusqueda('');
                }}
                className={`py-2 text-xs font-bold rounded-lg transition ${
                  modo === 'pendientes'
                    ? 'bg-white text-emerald-700 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                Pendientes ({clientesAgrupados.length})
              </button>
              <button
                onClick={() => {
                  setModo('recibos');
                  setBusqueda('');
                }}
                className={`py-2 text-xs font-bold rounded-lg transition ${
                  modo === 'recibos'
                    ? 'bg-white text-emerald-700 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                Recibos / Reimprimir
              </button>
            </div>

            {modo === 'pendientes' ? (
              <>
                <button
                  onClick={handleDescargarLote}
                  disabled={totalFacturasFiltradas === 0}
                  className="w-full bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 text-white font-semibold py-2.5 rounded-xl text-sm shadow-sm transition"
                >
                  Descargar Todas las Facturas ({totalFacturasFiltradas}) — PDF 2 por hoja
                </button>

                <input
                  type="text"
                  placeholder="Buscar por nombre, contrato o medidor..."
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
                />

                <div className="space-y-2.5">
                  {clientesFiltrados.map((c) => (
                    <button
                      key={c.codigo_contrato}
                      onClick={() => setClienteSeleccionado(c)}
                      className="w-full text-left p-4 rounded-xl border border-slate-200 bg-white shadow-sm hover:border-emerald-400 active:scale-[0.99] transition flex justify-between items-center"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">{c.nombre_completo}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Contrato: <span className="font-mono font-semibold">{c.codigo_contrato}</span> · Medidor: {c.numero_serie}
                        </p>
                        <span className="inline-block mt-1.5 px-2 py-0.5 text-[11px] font-semibold rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                          {c.facturas.length}{' '}
                          {c.facturas.length === 1 ? 'factura pendiente' : 'facturas pendientes'}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-xs text-slate-400 block">Deuda Total</span>
                        <span className="font-mono font-bold text-slate-900">
                          C$ {c.saldo_total.toFixed(2)}
                        </span>
                        <span className="text-[11px] font-semibold text-emerald-600 block mt-0.5">
                          Abrir →
                        </span>
                      </div>
                    </button>
                  ))}

                  {clientesFiltrados.length === 0 && (
                    <p className="text-center text-slate-500 py-8 text-sm">
                      No hay clientes con facturas pendientes.
                    </p>
                  )}
                </div>
              </>
            ) : (
              <>
                <input
                  type="text"
                  placeholder="Buscar por N° recibo, nombre o contrato..."
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
                />

                <div className="space-y-2.5">
                  {recibosFiltrados.map((r) => {
                    const datosPdf = formatearReciboDesdeBD(r);
                    return (
                      <div
                        key={r.id}
                        className="p-4 rounded-xl border border-slate-200 bg-white shadow-sm space-y-3"
                      >
                        <div className="flex justify-between items-start">
                          <div>
                            <p className="font-mono font-bold text-emerald-700 text-sm">
                              {r.numero_recibo}
                            </p>
                            <p className="font-semibold text-slate-900 text-sm">
                              {r.clientes?.nombre_completo}
                            </p>
                            <p className="text-xs text-slate-500">
                              {r.clientes?.codigo_contrato} · Período {r.lecturas?.periodo || 'N/A'} · {r.metodo_pago}
                            </p>
                          </div>
                          <div className="text-right">
                            <span className="font-mono font-bold text-slate-900">
                              C$ {Number(r.monto_pagado).toFixed(2)}
                            </span>
                            <span className="block text-[10px] text-slate-400">
                              {r.fecha_pago ? new Date(r.fecha_pago).toLocaleDateString('es-NI') : ''}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <button
                            onClick={() => verReciboPDF(datosPdf)}
                            className="bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-semibold py-2 rounded-lg text-xs transition"
                          >
                            Ver PDF
                          </button>
                          <button
                            onClick={() => descargarReciboPDF(datosPdf)}
                            className="bg-slate-800 hover:bg-slate-900 text-white font-semibold py-2 rounded-lg text-xs transition"
                          >
                            Descargar PDF
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {recibosFiltrados.length === 0 && (
                    <p className="text-center text-slate-500 py-8 text-sm">
                      No se encontraron recibos.
                    </p>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
