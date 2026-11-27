// Cadastro oficial extraído do PDF de 26/11/2026. Código é texto para preservar zeros.
(() => {
  const list = () => window.CADASTROS.tiposDocumentos || [];
  const code = value => {
    const raw = String(value ?? '').trim();
    return /^\d{1,3}$/.test(raw) ? raw.padStart(3, '0') : '';
  };
  const find = value => list().find(item => item.codigo === code(value)) || null;
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const label = entry => {
    const item = find(entry?.tipoDocumentoCodigo);
    return item ? item.codigo + ' — ' + item.nome : 'Tipo de documento não informado';
  };
  const options = value => {
    const selected = find(value)?.codigo || '';
    const unknown = String(value ?? '').trim();
    let html = '<option value="">Selecione o tipo de documento</option>';
    if (unknown && !selected) html += '<option selected value="' + escape(unknown) + '">Código não cadastrado: ' + escape(unknown) + '</option>';
    return html + list().map(item => '<option value="' + item.codigo + '"' + (item.codigo === selected ? ' selected' : '') + '>' + escape(item.codigo + ' — ' + item.nome) + '</option>').join('');
  };
  window.QuantaDocumentTypes = Object.freeze({find, label, options});
})();
