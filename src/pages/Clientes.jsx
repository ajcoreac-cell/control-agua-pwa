// src/pages/Clientes.jsx
import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../lib/supabaseClient';
import { descargarFacturaIndividual } from '../utils/pdfFacturas';

export default function Clientes() {
  const [clientes, setClientes] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [vistaInterna, setVistaInterna] = useState('lista'); // 'lista' | 'nuevo' | 'detalle'
  const [seleccionado, setSeleccionado] = useState(null);
  const [historial, setHistorial] = useState([]);
  const [cargandoHistorial, setCargandoHistorial] = useState(false);

  // Estado del formulario de nuevo cliente + medidor
  const [form, setForm] = useState({
    codigo_contrato: '',
    nombre_completo: '',
    telefono: '',
    direccion: '',
    sector: '',
    numero_serie: '',
    marca: '',
    diametro: '1/2"'
  });
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState(null);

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
        estado,
        medidores (id, numero_serie, marca, estado)
      `)
      .order('creado_en', { ascending: false });

    if (!error && data) {
      setClientes(data);
    }
  };

  useEffect(() => {
    cargarClientes();
  }, []);

  const filtrados = useMemo(() => {
    const q = busqueda.toLowerCase().trim();
    if (!q) return clientes;
    return clientes.filter(
      (c) =>
        c.nombre_completo.toLowerCase().includes(q) ||
        c.codigo_contrato.toLowerCase().includes(q) ||
        (c.sector || '').toLowerCase().includes(q) ||
        (c.medidores || []).some((m) => m.numero_serie.toLowerCase().includes(q))
    );
  }, [clientes, busqueda]);

  const abrirDetalle = async (cliente) => {
    setSeleccionado(cliente);
    setVistaInterna('detalle');
    setCargandoHistorial(true);
    setHistorial([]);

    const medidorIds = (cliente.medidores || []).map((m) => m.id);
    if (medidorIds.length === 0) {
      setCargandoHistorial(false);
      return;
    }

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
        pagos (numero_recibo, monto_pagado, metodo_pago, fecha_pago)
      `)
      .in('medidor_id', medidorIds)
      .order('periodo', { ascending: false });

    if (!error && data) {
      setHistorial(data);
    }
    setCargandoHistorial(false);
  };

  const handleGuardarCliente = async (e) => {
    e.preventDefault();
    setGuardando(true);
    setMensaje(null);

    // 1. Insertar cliente
    const { data: nuevoCliente, error: errorCliente } = await supabase
      .from('clientes')
      .insert([
        {
          codigo_contrato: form.codigo_contrato.trim().toUpperCase(),
          nombre_completo: form.nombre_completo.trim(),
          telefono: form.telefono.trim() || null,
          direccion: form.direccion.trim() || null,
          sector: form.sector.trim() || null
        }
      ])
      .select()
      .single();

    if (errorCliente) {
      setGuardando(false);
      setMensaje({ tipo: 'error', texto: `Error al crear cliente: ${errorCliente.message}` });
      return;
    }

    // 2. Insertar medidor asociado
    const { error: errorMedidor } = await supabase.from('medidores').insert([
      {
        cliente_id: nuevoCliente.id,
        numero_serie: form.numero_serie.trim().toUpperCase(),
        marca: form.marca.trim() || null,
        diametro: form.diametro
      }
    ]);

    setGuardando(false);

    if (errorMedidor) {
      setMensaje({
        tipo: 'error',
        texto: `Cliente creado, pero falló el medidor: ${errorMedidor.message}`
      });
      return;
    }

    setMensaje({ tipo: 'exito', texto: 'Cliente y medidor registrados correctamente.' });
    setForm({
      codigo_contrato: '',
      nombre_completo: '',
      telefono: '',
      direccion: '',
      sector: '',
      numero_serie: '',
      marca: '',
      diametro: '1/2"'
    });
    await cargarClientes();

    setTimeout(() => {
      setMensaje(null);
      setVistaInterna('lista');
    }, 1000);
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 pb-10">
      <header className="bg-slate-800 text-white px-4 py-4 shadow-md sticky top-0 z-10">
        <div className="max-w-lg mx-auto flex justify-between items-center">
          <div>
            <h1 className="text-lg font-bold">Clientes e Historial</h1>
            <p className="text-xs text-slate-300">
              {vistaInterna === 'lista' && `${clientes.length} clientes registrados`}
              {vistaInterna === 'nuevo' && 'Registrar nuevo cliente'}
              {vistaInterna === 'detalle' && 'Historial de lecturas y pagos'}
            </p>
          </div>

          {vistaInterna === 'lista' ? (
            <button
              onClick={() => {
                setMensaje(null);
                setVistaInterna('nuevo');
              }}
              className="text-sm bg-blue-600 hover:bg-blue-500 px-3 py-1.5 rounded-lg font-semibold transition"
            >
              + Nuevo
            </button>
          ) : (
            <button
              onClick={() => {
                setVistaInterna('lista');
                setSeleccionado(null);
                setMensaje(null);
              }}
              className="text-sm bg-slate-700 hover:bg-slate-600 px-3 py-1.5 rounded-lg transition"
            >
              ← Volver
            </button>
          )}
        </div>
      </header>

      <main className="max-w-lg mx-auto p-4">
        {vistaInterna === 'lista' && (
          <div className="space-y-4">
            <input
              type="text"
              placeholder="Buscar por nombre, contrato, sector o medidor..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-slate-300 shadow-sm focus:outline-none focus:ring-2 focus:ring-slate-500 bg-white"
            />

            <div className="space-y-2.5">
              {filtrados.map((c) => {
                const medidor = c.medidores?.[0];
                return (
                  <button
                    key={c.id}
                    onClick={() => abrirDetalle(c)}
                    className="w-full text-left p-4 rounded-xl border border-slate-200 bg-white shadow-sm hover:border-slate-400 active:scale-[0.99] transition flex justify-between items-center"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">{c.nombre_completo}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {c.codigo_contrato} · Medidor: {medidor?.numero_serie || 'Sin asignar'}
                      </p>
                      <p className="text-xs text-slate-400 mt-0.5">{c.sector || 'Sin sector'}</p>
                    </div>
                    <span className="text-xs font-semibold text-blue-600">Ver historial →</span>
                  </button>
                );
              })}

              {filtrados.length === 0 && (
                <p className="text-center text-slate-500 py-8 text-sm">
                  No se encontraron clientes.
                </p>
              )}
            </div>
          </div>
        )}

        {vistaInterna === 'nuevo' && (
          <form
            onSubmit={handleGuardarCliente}
            className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-4"
          >
            <h2 className="font-bold text-slate-900 border-b border-slate-100 pb-2">
              Datos del Cliente
            </h2>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Código Contrato *
                </label>
                <input
                  type="text"
                  required
                  placeholder="CON-002"
                  value={form.codigo_contrato}
                  onChange={(e) => setForm({ ...form, codigo_contrato: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Teléfono
                </label>
                <input
                  type="text"
                  placeholder="8888-0002"
                  value={form.telefono}
                  onChange={(e) => setForm({ ...form, telefono: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Nombre Completo *
              </label>
              <input
                type="text"
                required
                placeholder="Juan Carlos Pérez"
                value={form.nombre_completo}
                onChange={(e) => setForm({ ...form, nombre_completo: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Sector / Barrio
              </label>
              <input
                type="text"
                placeholder="Sector Norte"
                value={form.sector}
                onChange={(e) => setForm({ ...form, sector: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Dirección
              </label>
              <textarea
                rows={2}
                placeholder="Referencia de la vivienda..."
                value={form.direccion}
                onChange={(e) => setForm({ ...form, direccion: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <h2 className="font-bold text-slate-900 border-b border-slate-100 pb-2 pt-2">
              Datos del Medidor
            </h2>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  N° Serie Medidor *
                </label>
                <input
                  type="text"
                  required
                  placeholder="MED-1002"
                  value={form.numero_serie}
                  onChange={(e) => setForm({ ...form, numero_serie: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Marca
                </label>
                <input
                  type="text"
                  placeholder="Elster"
                  value={form.marca}
                  onChange={(e) => setForm({ ...form, marca: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {mensaje && (
              <div
                className={`p-3 rounded-xl text-sm font-medium ${
                  mensaje.tipo === 'exito'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-red-50 text-red-700 border border-red-200'
                }`}
              >
                {mensaje.texto}
              </div>
            )}

            <button
              type="submit"
              disabled={guardando}
              className="w-full bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 text-white font-bold py-3 rounded-xl shadow transition text-sm"
            >
              {guardando ? 'Guardando...' : 'Guardar Cliente y Medidor'}
            </button>
          </form>
        )}

        {vistaInterna === 'detalle' && seleccionado && (
          <div className="space-y-4">
            {/* Tarjeta de datos del cliente */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-blue-600">
                {seleccionado.codigo_contrato} · {seleccionado.estado}
              </span>
              <h2 className="text-xl font-bold text-slate-900">
                {seleccionado.nombre_completo}
              </h2>
              <p className="text-sm text-slate-500">{seleccionado.direccion || 'Sin dirección'}</p>
              <div className="text-xs text-slate-500 pt-2 flex flex-wrap gap-x-4 gap-y-1">
                <span>Tel: {seleccionado.telefono || 'N/A'}</span>
                <span>Sector: {seleccionado.sector || 'N/A'}</span>
                <span>Medidor: {seleccionado.medidores?.[0]?.numero_serie || 'N/A'}</span>
              </div>
            </div>

            <h3 className="text-sm font-bold text-slate-700 px-1">
              Histórico de Lecturas y Pagos
            </h3>

            {cargandoHistorial ? (
              <p className="text-center text-slate-500 text-sm py-6">Cargando historial...</p>
            ) : historial.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-sm text-slate-500">
                Este cliente aún no tiene lecturas registradas.
              </div>
            ) : (
              <div className="space-y-3">
                {historial.map((h) => (
                  <div
                    key={h.id}
                    className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-2"
                  >
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-slate-900">Período {h.periodo}</span>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-semibold rounded-full ${
                          h.estado_pago === 'PAGADO'
                            ? 'bg-emerald-100 text-emerald-700'
                            : h.estado_pago === 'PARCIAL'
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {h.estado_pago}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs bg-slate-50 p-2.5 rounded-lg">
                      <div>
                        <span className="text-slate-400 block">Ant. / Act.</span>
                        <span className="font-mono font-semibold text-slate-700">
                          {h.lectura_anterior} → {h.lectura_actual}
                        </span>
                      </div>
                      <div className="text-center">
                        <span className="text-slate-400 block">Consumo</span>
                        <span className="font-mono font-semibold text-blue-700">
                          {h.consumo_m3} m³
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-slate-400 block">Facturado</span>
                        <span className="font-mono font-bold text-slate-900">
                          C$ {Number(h.monto_facturado).toFixed(2)}
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={() =>
                        descargarFacturaIndividual({
                          periodo: h.periodo,
                          fecha_lectura: h.fecha_lectura,
                          lectura_anterior: h.lectura_anterior,
                          lectura_actual: h.lectura_actual,
                          consumo_m3: h.consumo_m3,
                          monto_facturado: h.monto_facturado,
                          estado_pago: h.estado_pago,
                          observacion: h.observacion,
                          nombre_completo: seleccionado.nombre_completo,
                          codigo_contrato: seleccionado.codigo_contrato,
                          direccion: seleccionado.direccion,
                          sector: seleccionado.sector,
                          numero_serie: seleccionado.medidores?.[0]?.numero_serie
                        })
                      }
                      className="w-full mt-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold py-2 rounded-lg transition"
                    >
                      Descargar Factura PDF (Individual)
                    </button>

                    {h.pagos && h.pagos.length > 0 && (
                      <div className="border-t border-slate-100 pt-2 space-y-1">
                        <p className="text-[11px] font-semibold text-slate-500">Pagos registrados:</p>
                        {h.pagos.map((p, idx) => (
                          <div
                            key={idx}
                            className="flex justify-between text-xs text-slate-600"
                          >
                            <span className="font-mono">
                              {p.numero_recibo} ({p.metodo_pago})
                            </span>
                            <span className="font-semibold text-emerald-700">
                              C$ {Number(p.monto_pagado).toFixed(2)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
