export function measure(row, arm) {
  const a = row.arms[arm],
    n = row.case.n,
    k = row.case.kappa,
    rho = row.rho,
    x = a.pressure;
  const edges = rho.map((v, i) => (2 * k) / (v + rho[(i + 1) % n]));
  const residual = x.map(
    (v, i) =>
      row.rhs[i] -
      (1 / rho[i] + edges[(i + n - 1) % n] + edges[i]) * v +
      edges[(i + n - 1) % n] * x[(i + n - 1) % n] +
      edges[i] * x[(i + 1) % n],
  );
  const norm = Math.max(...residual.map(Math.abs));
  return {
    residual: norm,
    bound: norm * Math.max(...rho),
    error: Math.max(...x.map((v, i) => Math.abs(v - row.reference[i]))),
  };
}
export function extent(values) {
  let low = Math.min(...values),
    high = Math.max(...values);
  if (low === high) {
    low -= 0.5;
    high += 0.5;
  }
  return [low, high];
}
