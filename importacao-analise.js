(() => {
  let preview = null, request = 0;
  const message = text => { el('analysisMessage').textContent = text; };
  const clean = value => typeof value === 'string' ? value.trim().slice(0, 2000) : '';
  function pending(e) {
    const list=[];
    if(!validDate(e.data)) list.push('data');
    if(!window.QuantaDocumentTypes.find(e.tipoDocumentoCodigo)) list.push('tipo de documento');
    if(!cadastros.despesas.some(d=>expenseCodeForTxt(d.codigo)===expenseCodeForTxt(e.despesaCodigo)) || !e.despesaNome) list.push('despesa');
    if(!e.centroNome || !onlyDigits(e.centroCodigo)) list.push('centro de custo e código');
    if(!e.fornecedorNome) list.push('fornecedor');
    if(!/^(\d{11}|\d{14})$/.test(e.fornecedorCnpjCpf||'')) list.push('CNPJ/CPF');
    if(typeof e.valor !== 'number' || !Number.isFinite(e.valor) || e.valor<=0) list.push('valor');
    return list;
  }
  function notes(e) {return [e.arquivoPdf, e.paginasPdf?.length ? 'Páginas: '+e.paginasPdf.join(', ') : '', e.observacoes].filter(Boolean).join(' · ');}
  function ready() {
    const issues=state.entries.flatMap((e,i)=>e.origemAnalise && pending(e).length ? [`Linha ${i+1}: ${pending(e).join(', ')}`] : []);
    if(issues.length) {alert('Complete os dados importados antes de enviar ao financeiro:\n'+issues.join('\n'));return false;}return true;
  }
  function parse(payload) {
    if(!payload || payload.tipo!=='analise-comprovantes-quanta' || payload.versao!==1 || !Array.isArray(payload.entries) || !payload.entries.length || payload.entries.length>2000) throw Error('Arquivo incompatível. Use o JSON de análise de comprovantes da Quanta, versão 1, com 1 a 2.000 despesas.');
    const loteId=clean(payload.loteId);
    if(!loteId) throw Error('O arquivo precisa identificar o lote (loteId).');
    const entries=payload.entries.map((raw,i)=>{
      if(!raw || typeof raw!=='object' || Array.isArray(raw)) throw Error(`Despesa ${i+1}: registro inválido.`);
      if(raw.valor!=null && (typeof raw.valor!=='number' || !Number.isFinite(raw.valor) || raw.valor<=0 || Math.abs(raw.valor*100-Math.round(raw.valor*100))>0.00001)) throw Error(`Despesa ${i+1}: valor deve ser numérico, positivo e ter até duas casas decimais, ou null se ilegível.`);
      const e={};
      for(const k of ['data','descricao','tipoDocumentoCodigo','despesaNome','despesaCodigo','centroNome','centroCodigo','fornecedorNome','fornecedorCnpjCpf','documento','arquivoPdf','observacoes']) e[k]=clean(raw[k]);
      e.data=parseExpenseDate(e.data);
      if(e.data && !validDate(e.data)) throw Error(`Despesa ${i+1}: data inválida. Use AAAA-MM-DD ou deixe em branco.`);
      e.fornecedorCnpjCpf=onlyDigits(e.fornecedorCnpjCpf);
      const type=window.QuantaDocumentTypes.find(e.tipoDocumentoCodigo);
      if(e.tipoDocumentoCodigo&&!type) throw Error(`Despesa ${i+1}: tipo de documento não cadastrado.`);
      e.tipoDocumentoNome=type?.nome||'';
      e.valor=raw.valor??null;
      if(raw.paginasPdf!=null && (!Array.isArray(raw.paginasPdf)||raw.paginasPdf.some(n=>!Number.isInteger(n)||n<1))) throw Error(`Despesa ${i+1}: páginas inválidas.`);
      e.paginasPdf=raw.paginasPdf||[];
      e.origemAnalise=loteId;
      return e;
    });
    const totalCentavos=entries.reduce((n,e)=>n+Math.round((e.valor||0)*100),0);
    if(payload.totalInformado!=null && (typeof payload.totalInformado!=='number'||!Number.isFinite(payload.totalInformado)||Math.abs(payload.totalInformado-totalCentavos/100)>0.005)) throw Error('O total informado no arquivo não corresponde à soma das despesas. Solicite a revisão da análise.');
    return {loteId,entries,totalCentavos};
  }
  function cancel() {request++;preview=null;el('analysisPreview').hidden=true;el('analysisFile').value='';}
  el('chooseAnalysis').onclick=()=>el('analysisFile').click();
  el('cancelAnalysis').onclick=()=>{cancel();message('Importação cancelada. Nenhum lançamento foi alterado.');};
  el('analysisFile').onchange=async event=>{
    const file=event.target.files[0];cancel();if(!file)return;const token=request;
    try {
      if(file.size>5*1024*1024)throw Error('O JSON deve ter no máximo 5 MB.');
      const text=await file.text();if(token!==request)return;
      const candidate=parse(JSON.parse(text));
      const canonical=JSON.stringify(candidate.entries.map(({origemAnalise,...e})=>e));
      const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical));if(token!==request)return;
      candidate.hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
      if((state.importedBatches||[]).some(b=>b.loteId===candidate.loteId||b.hash===candidate.hash))throw Error('Este lote já foi importado. Use Editar nos lançamentos existentes.');
      preview=candidate;
      el('analysisSummary').textContent=`${candidate.entries.length} despesas · Total dos valores identificados: ${brl(candidate.totalCentavos/100)} · ${candidate.entries.filter(e=>e.valor==null).length} sem valor · ${candidate.entries.filter(e=>pending(e).length).length} com dados a completar. Os lançamentos existentes serão mantidos.`;
      el('analysisRows').replaceChildren();
      for(const e of candidate.entries) {
        const tr=document.createElement('tr');
        for(const text of [formatDate(e.data),e.fornecedorNome,e.valor==null?'Não identificado':brl(e.valor),notes(e),pending(e).join(', ')||'Dados completos']){const td=document.createElement('td');td.textContent=text;tr.appendChild(td);}
        el('analysisRows').appendChild(tr);
      }
      el('analysisPreview').hidden=false;message('Confira a prévia antes de adicionar.');
    }catch(error){preview=null;el('analysisPreview').hidden=true;message(error instanceof SyntaxError?'Não foi possível ler o JSON. Verifique o arquivo da análise.':error.message);}
  };
  el('confirmAnalysis').onclick=()=>{
    if(!preview)return;
    if(state.editingId){message('Salve ou cancele a edição em andamento antes de importar.');return;}
    const previous=state.entries, history=state.importedBatches||[];
    if(history.some(b=>b.loteId===preview.loteId||b.hash===preview.hash)){cancel();message('Este lote já foi importado.');return;}
    try {
      state.entries=[...previous,...preview.entries.map(e=>({...e,id:makeId()}))];
      state.importedBatches=[...history,{loteId:preview.loteId,hash:preview.hash}];
      saveState();const count=preview.entries.length;cancel();message(`${count} despesas adicionadas. Use Editar para completar os dados pendentes.`);
    }catch(error){state.entries=previous;state.importedBatches=history;render();message('Não foi possível salvar. Nenhum lançamento foi adicionado. Faça backup e libere espaço no navegador.');}
  };
  window.QuantaAnalysis={pending,notes,ready,parse};render();
})();
