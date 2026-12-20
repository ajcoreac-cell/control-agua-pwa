// src/pages/RegistroLecturas.jsx
import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../lib/supabaseClient';

/**
 * Calcula el monto facturado según el tarifario de Supabase.
 * SIEMPRE cobra el cargo_fijo, incluso cuando consumoM3 es 0.
 */
export function calcularMontoFacturado(consumoM3, tarifa) {
  const c = Math.max(0, Number(consumoM3) || 0);
  const cargoFijo = Number(tarifa?.cargo_fijo ?? 50);
  const l1 = Number(tarifa?.tramo1_limite ?? 10);
  const p1 = Number(tarifa?.tramo1_precio ?? 15);
  const l2 = Number(tarifa?.tramo2_limite ?? 20);
  const p2 = Number(tarifa?.tramo2_precio ?? 22);
  const p3 = Number(tarifa?.tramo3_precio ?? 30);

  let total = cargoFijo;

  if (c > 0) {
    const t1 = Math.min(c, l1);
    total += t1 * p1;

    if (c > l1) {
      const t2 = Math.min(c - l1, l2 - l1);
      total += t2 * p2;
    }

    if (c > l2) {
      const t3 = c - l2;
      total += t3 * p3;
    }
  }

  return Number(total.toFixed(2));
}

export default function RegistroLecturas() {
  const [medidores, setMedidores] = useState([]);
  const [tarifa, setTarifa] = useState({
    cargo_fijo: 50,
    tramo1_limite: 10,
    tramo1_precio: 15,
    tramo2_limite: 20,
    tramo2_precio: 22,
    tramo3_precio: 30
  });
  const [busqueda, setBusqueda] = useState('');
  const [medidorSel, setMedidorSel] = useState(null);
  const [lecturaAnterior, setLecturaAnterior] = useState(0);
  const [lecturaActual, setLecturaActual] = useState('');
  const [periodo, setPeriodo] = useState(new Date().toISOString().slice(0, 7));
  const [fechaLectura, setFechaLectura] = useState(new Date().toISOString().slice(0, 10));
  const [observacion, setObservacion] = useState('');
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState(null);

  const cargarDatosIniciales = async () => {
    setCargando(true);
    try {
      const [{ data: dataTarifa }, { data: dataMedidores }] = await Promise.all([
        supabase.from('tarifas').select('*').eq('id', 1).maybeSingle(),
        supabase
          .from('medidores')
          .select(`
            id,
            numero_serie,
            marca,
            clientes (id, codigo_contrato, nombre_completo, direccion, sector),
            lecturas (lectura_actual, periodo, fecha_lectura)
          `)
          .order('numero_serie', { ascending: true })
      ]);

      if (dataTarifa) setTarifa(dataTarifa);
      if (dataMedidores) {
        const procesados = dataMedidores.map((m) => {
          const listaLecturas = Array.isArray(m.lecturas) ? m.lecturas : [];
          const ordenadas = [...listaLecturas].sort((a, b) =>
            (b.periodo || '').localeCompare(a.periodo || '')
          );
          const ultima = ordenadas[0] || null;
          const yaLeidoEstePeriodo = listaLecturas.some((l) => l.periodo === periodo);
          return {
            ...m,
            ultima_lectura: ultima ? Number(ultima.lectura_actual) : 0,
            ultimo_periodo: ultima?.periodo || 'Sin lecturas',
            leido_periodo_actual: yaLeidoEstePeriodo
          };
        });
        setMedidores(procesados);
      }
    } catch (err) {
      setMensaje({ tipo: 'error', texto: `Error al cargar datos: ${err.message}` });
    }
    setCargando(false);
  };

  useEffect(() => {
    cargarDatosIniciales();
  }, [periodo]);

  const medidoresFiltrados = useMemo(() => {
    const q = busqueda.toLowerCase().trim();
    if (!q) return medidores;
    return medidores.filter((m) => {
      const c = m.clientes;
      return (
        (m.numero_serie || '').toLowerCase().includes(q) ||
        (c?.nombre_completo || '').toLowerCase().includes(q) ||
        (c?.codigo_contrato || '').toLowerCase().includes(q) ||
        (c?.sector || '').toLowerCase().includes(q)
      );
    });
  }, [medidores, busqueda]);

  const seleccionarMedidor = (m) => {
    setMedidorSel(m);
    setLecturaAnterior(m.ultima_lectura);
    setLecturaActual(''); // Inicia vacía para que el lecturista la digite
    setObservacion('');
    setMensaje(null);
  };

  const consumoPrevio = useMemo(() => {
    const act = parseFloat(lecturaActual);
    const ant = Number(lecturaAnterior) || 0;
    if (isNaN(act) || act < ant) return 0;
    return Number((act - ant).toFixed(2));
  }, [lecturaActual, lecturaAnterior]);

  const montoPrevio = useMemo(() => {
    return calcularMontoFacturado(consumoPrevio, tarifa);
  }, [consumoPrevio, tarifa]);

  const handleGuardarLectura = async (e) => {
    e.preventDefault();
    if (!medidorSel) return;

    const act = parseFloat(lecturaActual);
    const ant = Number(lecturaAnterior) || 0;

    if (isNaN(act)) {
      setMensaje({ tipo: 'error', texto: 'Ingresa una lectura actual válida.' });
      return;
    }
    if (act < ant) {
      setMensaje({
        tipo: 'error',
        texto: `La lectura actual (${act}) no puede ser menor a la anterior (${ant}).`
      });
      return;
    }

    setGuardando(true);
    setMensaje(null);

    const { data: tarifaVigente } = await supabase
      .from('tarifas')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    const tarifaUsar = tarifaVigente || tarifa;
    const consumo = Number((act - ant).toFixed(2));
    const montoFacturado = calcularMontoFacturado(consumo, tarifaUsar);

    const { error } = await supabase.from('lecturas').insert([
      {
        medidor_id: medidorSel.id,
        periodo,
        fecha_lectura: fechaLectura,
        lectura_anterior: ant,
        lectura_actual: act,
        monto_facturado: montoFacturado,
        estado_pago: 'PENDIENTE',
        observacion: observacion.trim() || null
      }
    ]);

    setGuardando(false);

    if (error) {
      setMensaje({ tipo: 'error', texto: `Error al guardar lectura: ${error.message}` });
      return;
    }

    setMensaje({
      tipo: 'ok',
      texto: `Lectura guardada (${consumo} m³). Monto facturado: C$ ${montoFacturado.toFixed(2)}`
    });
    setMedidorSel(null);
    setLecturaActual('');
    setObservacion('');
    await cargarDatosIniciales();
  };

  return (
    <div className="max-w-lg mx-auto p-4 space-y-4">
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

      {medidorSel ? (
        <form
          onSubmit={handleGuardarLectura}
          className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-4"
        >
          <div className="flex justify-between items-start border-b border-slate-100 pb-3">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-blue-700">
                {medidorSel.clientes?.codigo_contrato} · Medidor {medidorSel.numero_serie}
              </span>
              <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                {medidorSel.clientes?.nombre_completo}
              </h2>
              <p className="text-xs text-slate-500">
                {medidorSel.clientes?.sector || ''} · Último período: {medidorSel.ultimo_periodo}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setMedidorSel(null);
                setMensaje(null);
              }}
              className="text-xs text-slate-500 underline"
            >
              Cambiar
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Período
              </label>
              <input
                type="month"
                required
                value={periodo}
                onChange={(e) => setPeriodo(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Fecha de Lectura
              </label>
              <input
                type="date"
                required
                value={fechaLectura}
                onChange={(e) => setFechaLectura(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Lectura Anterior (m³)
              </label>
              <input
                type="number"
                step="0.01"
                readOnly
                tabIndex={-1}
                value={lecturaAnterior}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-slate-100 text-slate-600 font-mono font-bold text-base cursor-not-allowed"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Lectura Actual (m³)
              </label>
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                required
                placeholder="Ej: 120"
                value={lecturaActual}
                onChange={(e) => setLecturaActual(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-blue-400 font-mono font-bold text-base focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 space-y-1.5">
            <div className="flex justify-between text-xs text-blue-800">
              <span>Consumo calculado:</span>
              <span className="font-mono font-bold">{consumoPrevio} m³</span>
            </div>
            <div className="flex justify-between text-xs text-blue-800">
              <span>Cargo fijo base:</span>
              <span className="font-mono">C$ {Number(tarifa.cargo_fijo ?? 50).toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-base font-bold text-blue-900 border-t border-blue-200 pt-1.5">
              <span>Total a Facturar:</span>
              <span className="font-mono">C$ {montoPrevio.toFixed(2)}</span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Observaciones (opcional)
            </label>
            <textarea
              rows={2}
              placeholder="Ej: Medidor en buen estado, posible fuga..."
              value={observacion}
              onChange={(e) => setObservacion(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={guardando}
            className="w-full bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 text-white font-bold py-3.5 rounded-xl shadow transition text-sm"
          >
            {guardando ? 'Guardando...' : 'Guardar Lectura'}
          </button>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="flex gap-2 items-center">
            <input
              type="text"
              placeholder="Buscar por nombre, contrato, medidor o sector..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="flex-1 px-4 py-3 rounded-xl border border-slate-300 shadow-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
            />
            <input
              type="month"
              value={periodo}
              onChange={(e) => setPeriodo(e.target.value)}
              className="px-2.5 py-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
              title="Período a revisar"
            />
          </div>

          {cargando ? (
            <p className="text-center text-sm text-slate-500 py-8">Cargando medidores...</p>
          ) : (
            <div className="space-y-2.5">
              {medidoresFiltrados.map((m) => (
                <button
                  key={m.id}
                  onClick={() => seleccionarMedidor(m)}
                  className={`w-full text-left p-4 rounded-xl border shadow-sm active:scale-[0.99] transition flex justify-between items-center ${
                    m.leido_periodo_actual
                      ? 'bg-emerald-50/60 border-emerald-300 hover:border-emerald-400'
                      : 'bg-white border-slate-200 hover:border-blue-400'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-slate-900 text-sm">
                        {m.clientes?.nombre_completo || 'Sin cliente'}
                      </p>
                      {m.leido_periodo_actual && (
                        <span className="px-2 py-0.5 text-[10px] font-bold uppercase rounded-full bg-emerald-600 text-white">
                          Listo
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      <span className="font-mono font-semibold">
                        {m.clientes?.codigo_contrato || 'N/A'}
                      </span>{' '}
                      · Medidor: {m.numero_serie}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Último período: {m.ultimo_periodo}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-slate-400 block">Últ. lectura</span>
                    <span className="font-mono font-bold text-slate-900 text-sm">
                      {m.ultima_lectura} m³
                    </span>
                    <span
                      className={`text-[11px] font-semibold block mt-0.5 ${
                        m.leido_periodo_actual ? 'text-emerald-700' : 'text-blue-700'
                      }`}
                    >
                      {m.leido_periodo_actual ? 'Listo ✓' : 'Registrar →'}
                    </span>
                  </div>
                </button>
              ))}

              {medidoresFiltrados.length === 0 && (
                <p className="text-center text-slate-500 py-8 text-sm">
                  No se encontraron medidores.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
