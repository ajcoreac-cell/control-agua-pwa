// utils/tarifas.js
export function calcularMontoEscalonado(consumoM3, tarifas) {
  if (consumoM3 < 0 || !tarifas?.length) return 0;

  let montoTotal = 0;
  let m3Restantes = consumoM3;

  // Ordenar rangos de menor a mayor
  const ordenadas = [...tarifas].sort((a, b) => a.rango_inicio_m3 - b.rango_inicio_m3);

  for (const bloque of ordenadas) {
    if (bloque.cuota_fija > 0) {
      montoTotal += Number(bloque.cuota_fija);
    }

    if (m3Restantes <= 0) continue;

    const inicio = Number(bloque.rango_inicio_m3);
    const fin = bloque.rango_fin_m3 !== null ? Number(bloque.rango_fin_m3) : Infinity;
    const capacidadBloque = fin === Infinity ? m3Restantes : Math.max(0, fin - (inicio > 0 ? inicio - 0.01 : 0));

    const m3EnEsteBloque = Math.min(m3Restantes, capacidadBloque);
    montoTotal += m3EnEsteBloque * Number(bloque.precio_m3);
    m3Restantes -= m3EnEsteBloque;
  }

  return Number(montoTotal.toFixed(2));
}
