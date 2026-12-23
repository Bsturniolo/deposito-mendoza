'use strict';
/* Cómo se ve la app: "catalogo" (el estilo de los catálogos) o "beta" (el anterior).
   Se guarda en cada dispositivo. Se carga en el <head> para que la app abra directo con el estilo elegido. */
const ESTILOS = [['catalogo', 'Catálogo (la nueva)'], ['beta', 'Beta (la anterior)']];
const estiloActual = () => { try { return localStorage.getItem('estilo') === 'beta' ? 'beta' : 'catalogo'; } catch (e) { return 'catalogo'; } };
function aplicarEstilo() {
  const beta = estiloActual() === 'beta';
  document.getElementById('cssBeta').media = beta ? 'all' : 'not all';
  document.querySelector('meta[name=theme-color]').content = beta ? '#1a1a1a' : '#ffffff';
}
aplicarEstilo();
