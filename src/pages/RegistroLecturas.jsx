// src/pages/RegistroLecturas.jsx
import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../lib/supabaseClient'; // Asegúrate de configurar tu cliente
import { calcularMontoEscalonado } from '../utils/tarifas';

export default function RegistroLecturas() {
  const [medidores, setMedidores] = useState([]);
  const [tarifas, setTarifas] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [seleccionado, setSeleccionado] = useState(null);
  
  // Estado del formulario
  const [lecturaActual, setLecturaActual] = useState('');
  const [observacion, setObservacion] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState(null);

  // Periodo actual 'YYYY-MM'
  const periodoActual = new Date().toISOString().slice(0, 7);

  // Cargar datos iniciales (en una PWA real aquí puedes integrar fallback a IndexedDB/localStorage)
  useEffect(() => {
    async function cargarDatos() {
      const [{ data: dataTarifas }, { data: dataMedidores }] = await Promise.all([
        supabase.from('tarifas').select('*').eq('activa', true),
        supabase
          .from('medidores')
          .select(`
            id,
            numero_serie,
            clientes (id, codigo_contrato, nombre_completo, sector, direccion),
            lecturas (lectura_actual, periodo)
          `)
          .eq('estado', 'OPERATIVO')
      ]);

      if (dataTarifas) setTarifas(dataTarifas);
      if (dataMedidores) {
        // Obtener la última lectura registrada para cada medidor
        const formateados = dataMedidores.map((m) => {
          const ordenadas = (m.lecturas || []).sort((a, b) => b.periodo.localeCompare(a.periodo));
          const yaRegistradoEsteMes = ordenadas.some((l) => l.periodo === periodoActual);
          return {
            ...m,
            lectura_anterior: ordenadas.length > 0 ? Number(ordenadas[0].lectura_actual) : 0,
            completado: yaRegistradoEsteMes
          };
        });
        setMedidores(formateados);
      }
    }
    cargarDatos();
  }, [periodoActual]);

  // Filtrar medidores en la lista
  const medidoresFiltrados = useMemo(() => {
    const q = busqueda.toLowerCase().trim();
    if (!q) return medidores;
    return medidores.filter(
      (m) =>
        m.numero_serie.toLowerCase().includes(q) ||
        m.clientes?.nombre_completo.toLowerCase().includes(q) ||
        m.clientes?.codigo_contrato.toLowerCase().includes(q)
    );
  }, [medidores, busqueda]);

  // Cálculos en vivo para el medidor seleccionado
  const numLecturaActual = parseFloat(lecturaActual);
  const esNumeroValido = !isNaN(numLecturaActual);
  const consumo = seleccionado && esNumeroValido ? numLecturaActual - seleccionado.lectura_anterior : 0;
  const montoEstimado = consumo >= 0 ? calcularMontoEscalonado(consumo, tarifas) : 0;
  const lecturaInvalida = esNumeroValido && seleccionado && numLecturaActual < seleccionado.lectura_anterior;

  const handleGuardar = async (e) => {
    e.preventDefault();
    if (!seleccionado || !esNumeroValido || lecturaInvalida) return;

    setGuardando(true);
    setMensaje(null);

    const { error } = await supabase.from('lecturas').insert([
      {
        medidor_id: seleccionado.id,
        periodo: periodoActual,
        lectura_anterior: seleccionado.lectura_anterior,
        lectura_actual: numLecturaActual,
        monto_facturado: montoEstimado,
        observacion: observacion.trim() || null
      }
    ]);

    setGuardando(false);

    if (error) {
      setMensaje({ tipo: 'error', texto: `Error al guardar: ${error.message}` });
      return;
    }

    setMensaje({ tipo: 'exito', texto: 'Lectura registrada correctamente.' });

    // Actualizar estado local para marcar como completado sin recargar
    setMedidores((prev) =>
      prev.map((m) =>
        m.id === seleccionado.id
          ? { ...m, completado: true, lectura_anterior: numLecturaActual }
          : m
      )
    );

    // Limpiar formulario y volver a la lista después de 1 segundo
    setTimeout(() => {
      setSeleccionado(null);
      setLecturaActual('');
      setObservacion('');
      setMensaje(null);
    }, 1000);
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 pb-10">
      {/* Header fijo */}
      <header className="bg-blue-700 text-white px-4 py-4 shadow-md sticky top-0 z-10">
        <div className="max-w-lg mx-auto flex justify-between items-center">
          <div>
            <h1 className="text-lg font-bold">Registro de Lecturas</h1>
            <p className="text-xs text-blue-200">Período: {periodoActual}</p>
          </div>
          {seleccionado && (
            <button
              onClick={() => {
                setSeleccionado(null);
                setLecturaActual('');
                setObservacion('');
                setMensaje(null);
              }}
              className="text-sm bg-blue-600 hover:bg-blue-500 px-3 py-1.5 rounded-lg transition"
            >
              ← Volver
            </button>
          )}
        </div>
      </header>

      <main className="max-w-lg mx-auto p-4">
        {!seleccionado ? (
          /* VISTA 1: Buscador y lista de medidores */
          <div className="space-y-4">
            <input
              type="text"
              placeholder="Buscar por nombre, contrato o N° medidor..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-slate-300 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            />

            <div className="space-y-2.5">
              {medidoresFiltrados.map((m) => (
                <button
                  key={m.id}
                  onClick={() => {
                    if (!m.completado) setSeleccionado(m);
                  }}
                  disabled={m.completado}
                  className={`w-full text-left p-4 rounded-xl border shadow-sm transition flex justify-between items-center ${
                    m.completado
                      ? 'bg-emerald-50 border-emerald-200 opacity-80 cursor-default'
                      : 'bg-white border-slate-200 hover:border-blue-400 active:scale-[0.99]'
                  }`}
                >
                  <div>
                    <p className="font-semibold text-slate-900">{m.clientes?.nombre_completo}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Contrato: {m.clientes?.codigo_contrato} · Medidor: {m.numero_serie}
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">{m.clientes?.sector || 'Sin sector'}</p>
                  </div>
                  <div className="text-right">
                    {m.completado ? (
                      <span className="inline-block px-2.5 py-1 text-xs font-semibold bg-emerald-100 text-emerald-700 rounded-full">
                        Listo
                      </span>
                    ) : (
                      <div>
                        <span className="text-xs text-slate-400 block">Ant.</span>
                        <span className="font-mono font-bold text-slate-700">{m.lectura_anterior}</span>
                      </div>
                    )}
                  </div>
                </button>
              ))}

              {medidoresFiltrados.length === 0 && (
                <p className="text-center text-slate-500 py-8 text-sm">
                  No se encontraron medidores con ese criterio.
                </p>
              )}
            </div>
          </div>
        ) : (
          /* VISTA 2: Formulario de captura de lectura */
          <form onSubmit={handleGuardar} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-5">
            <div className="border-b border-slate-100 pb-4">
              <span className="text-xs font-semibold uppercase tracking-wider text-blue-600">
                {seleccionado.clientes?.codigo_contrato} · Medidor {seleccionado.numero_serie}
              </span>
              <h2 className="text-xl font-bold text-slate-900 mt-1">
                {seleccionado.clientes?.nombre_completo}
              </h2>
              <p className="text-sm text-slate-500">{seleccionado.clientes?.direccion}</p>
            </div>

            {/* Referencia lectura anterior */}
            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div>
                <p className="text-xs text-slate-500">Lectura Anterior</p>
                <p className="text-lg font-mono font-bold text-slate-800">
                  {seleccionado.lectura_anterior} m³
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500">Consumo Mes</p>
                <p
                  className={`text-lg font-mono font-bold ${
                    lecturaInvalida ? 'text-red-600' : 'text-blue-700'
                  }`}
                >
                  {esNumeroValido ? `${consumo.toFixed(2)} m³` : '--'}
                </p>
              </div>
            </div>

            {/* Input lectura actual */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Lectura Actual (m³)
              </label>
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                required
                autoFocus
                placeholder={`Ej: ${seleccionado.lectura_anterior + 12}`}
                value={lecturaActual}
                onChange={(e) => setLecturaActual(e.target.value)}
                className={`w-full text-2xl font-mono font-bold px-4 py-3 rounded-xl border focus:outline-none focus:ring-2 ${
                  lecturaInvalida
                    ? 'border-red-400 focus:ring-red-400 bg-red-50'
                    : 'border-slate-300 focus:ring-blue-500'
                }`}
              />
              {lecturaInvalida && (
                <p className="text-xs text-red-600 mt-1.5 font-medium">
                  La lectura actual no puede ser menor a la lectura anterior ({seleccionado.lectura_anterior}).
                </p>
              )}
              {consumo > 50 && !lecturaInvalida && (
                <p className="text-xs text-amber-600 mt-1.5 font-medium">
                  ⚠️ Consumo alto ({consumo.toFixed(2)} m³). Verifica el medidor por posibles fugas.
                </p>
              )}
            </div>

            {/* Monto estimado */}
            {esNumeroValido && !lecturaInvalida && (
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex justify-between items-center">
                <span className="text-sm font-medium text-blue-900">Total estimado a facturar:</span>
                <span className="text-xl font-bold text-blue-700">
                  C$ {montoEstimado.toFixed(2)}
                </span>
              </div>
            )}

            {/* Observaciones */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Observaciones (opcional)
              </label>
              <textarea
                rows={2}
                placeholder="Ej: Medidor empañado, fuga visible, etc."
                value={observacion}
                onChange={(e) => setObservacion(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              />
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
              disabled={guardando || lecturaInvalida || !esNumeroValido}
              className="w-full bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 text-white font-bold py-3.5 rounded-xl shadow transition text-base"
            >
              {guardando ? 'Guardando...' : 'Guardar Lectura'}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
