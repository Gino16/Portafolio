import { visit } from 'unist-util-visit';

/**
 * Escapa caracteres HTML para que el navegador preserve literalmente la sintaxis
 * Mermaid (flechas `-->`, etiquetas `<br/>`, comparaciones, etc.) dentro de `<pre>`.
 * El script cliente lee `el.textContent` y obtiene el diagrama intacto.
 */
function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

/**
 * Plugin Remark que transforma bloques ```mermaid en contenedores dedicados
 * antes de que Shiki los resalte como código estático.
 */
export function remarkMermaid() {
  return (tree) => {
    visit(tree, 'code', (node, index, parent) => {
      if (node.lang !== 'mermaid' || !parent || typeof index !== 'number') return;

      const escaped = escapeHtml(node.value);
      parent.children[index] = {
        type: 'html',
        value: `<div class="mermaid-wrapper" data-mermaid-container><pre class="mermaid">${escaped}</pre></div>`,
      };
    });
  };
}
