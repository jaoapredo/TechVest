import { useState, useEffect } from 'react';
import { Doughnut, Line, Bar } from 'react-chartjs-2';
import { 
  Chart as ChartJS, ArcElement, Tooltip, Legend, Title,
  CategoryScale, LinearScale, PointElement, LineElement, BarElement, Filler
} from 'chart.js';
import './App.css'; 

ChartJS.register(
  ArcElement, Tooltip, Legend, Title,
  CategoryScale, LinearScale, PointElement, LineElement, BarElement, Filler
);

// --- DICIONÁRIO DE TRADUÇÃO DE MÉTRICAS (MANTIDO) ---
const METRIC_TRANSLATIONS = {
    "Total Revenue": "Receita Total", "Operating Revenue": "Receita Operacional", "Cost Of Revenue": "Custo da Receita", "Gross Profit": "Lucro Bruto",
    "Operating Expense": "Despesas Operacionais", "Operating Income": "Lucro Operacional", "Net Income": "Lucro Líquido", "Pretax Income": "Lucro Antes Impostos",
    "Tax Provision": "Impostos", "Net Income Common Stockholders": "Lucro Líq. Acionistas", "Basic EPS": "LPA Básico", "Diluted EPS": "LPA Diluído", "EBITDA": "EBITDA",
    "Total Assets": "Ativos Totais", "Current Assets": "Ativos Circulantes", "Cash And Cash Equivalents": "Caixa e Equiv.", "Total Liabilities Net Minority Interest": "Passivos Totais",
    "Current Liabilities": "Passivos Circulantes", "Total Equity Gross Minority Interest": "Patrimônio Líquido", "Retained Earnings": "Lucros Acumulados", "Goodwill": "Ágio",
    "Operating Cash Flow": "Fluxo Caixa Operacional", "Investing Cash Flow": "Fluxo Caixa Investimento", "Financing Cash Flow": "Fluxo Caixa Financiamento", "Free Cash Flow": "Fluxo Caixa Livre", "Capital Expenditure": "CAPEX", "Net PPE": "Imobilizado"
};

function Sidebar({ isSidebarOpen, setIsSidebarOpen, paginaAtiva, setPaginaAtiva }) {
  const toggleIcon = isSidebarOpen ? '«' : '»';
  return (
    <div className={`sidebar ${isSidebarOpen ? '' : 'recolhida'}`}>
      <div className="sidebar-header">
        <span className="sidebar-logo">Vest</span>
        <button className="sidebar-toggle" onClick={() => setIsSidebarOpen(!isSidebarOpen)}>{toggleIcon}</button>
      </div>
      <ul className="sidebar-nav">
        <li className={`sidebar-nav-item ${paginaAtiva === 'portfolio' ? 'ativo' : ''}`} onClick={() => setPaginaAtiva('portfolio')}>
          <span className="icon"></span><span className="nav-text">Portfólio</span>
        </li>
        <li className={`sidebar-nav-item ${paginaAtiva === 'analise' ? 'ativo' : ''}`} onClick={() => setPaginaAtiva('analise')}>
          <span className="icon"></span><span className="nav-text">Análise de Ações</span>
        </li>
        <li className={`sidebar-nav-item ${paginaAtiva === 'adicionar' ? 'ativo' : ''}`} onClick={() => setPaginaAtiva('adicionar')}>
          <span className="icon"></span><span className="nav-text">Transações</span>
        </li>
      </ul>
    </div>
  );
}

// --- COMPONENTE: NOVO - LISTA DE TRANSAÇÕES ---
function ListaTransacoes({ onUpdate }) {
  const [transacoes, setTransacoes] = useState([]);
  const [loading, setLoading] = useState(true);

  const carregarTransacoes = async () => {
    setLoading(true);
    try {
      const res = await fetch('import.meta.env.VITE_API_URL/api/transacoes');
      const data = await res.json();
      setTransacoes(data);
    } catch (e) {
      console.error("Erro ao buscar transações", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    carregarTransacoes();
  }, []);

  const deletarTransacao = async (id) => {
    if (!window.confirm("Tem certeza que deseja excluir esta transação?")) return;
    try {
      const res = await fetch(`import.meta.env.VITE_API_URL/api/transacao/${id}`, { method: 'DELETE' });
      if (res.ok) {
        carregarTransacoes(); // Recarrega a lista
        onUpdate(); // Avisa o App para atualizar o portfólio
      } else {
        alert("Erro ao excluir");
      }
    } catch (e) {
      alert("Erro ao excluir: " + e.message);
    }
  };

  if (loading) return <div>Carregando histórico...</div>;

  return (
    <div className="tabela-container-scroll" style={{maxHeight: '500px'}}>
      <table className="tabela-ativos">
        <thead>
          <tr>
            <th>Data</th>
            <th>Tipo</th>
            <th>Ativo</th>
            <th>Qtd</th>
            <th>Preço</th>
            <th>Ação</th>
          </tr>
        </thead>
        <tbody>
          {transacoes.map((t) => (
            <tr key={t.id}>
              <td>{t.data_compra}</td>
              <td style={{
                  color: t.tipo === 'COMPRA' ? '#10b981' : '#ef4444',
                  fontWeight: 600
              }}>{t.tipo}</td>
              <td><strong>{t.ticker}</strong></td>
              <td>{t.quantidade}</td>
              <td>${t.preco_compra.toFixed(2)}</td>
              <td>
                <button 
                   className="btn-delete"
                   onClick={() => deletarTransacao(t.id)}
                   title="Excluir Transação"
                >
                   🗑️
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {transacoes.length === 0 && <p style={{textAlign:'center', marginTop:'1rem', color:'#999'}}>Nenhuma transação encontrada.</p>}
    </div>
  );
}

// --- COMPONENTE: FORMULÁRIO MANUAL ---
function FormularioManual({ onSuccess }) {
  const [tipo, setTipo] = useState('COMPRA');
  const [ticker, setTicker] = useState('');
  const [quantidade, setQuantidade] = useState('');
  const [preco_compra, setPrecoCompra] = useState('');
  const [data_compra, setDataCompra] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [mensagem, setMensagem] = useState(null);
  const precoLabel = tipo === 'COMPRA' ? 'Preço de Compra (por ação, em USD)' : 'Preço de Venda (por ação, em USD)';

  const handleSubmit = async (e) => {
    e.preventDefault(); setEnviando(true); setMensagem(null);
    const dadosTransacao = { tipo, ticker: ticker.toUpperCase(), quantidade: parseFloat(quantidade), preco_compra: parseFloat(preco_compra), data_compra };
    if (!ticker || !quantidade || !preco_compra || !data_compra) { setMensagem({ type: 'erro', texto: 'Preencha tudo.' }); setEnviando(false); return; }
    try {
      const res = await fetch('import.meta.env.VITE_API_URL/api/transacao', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dadosTransacao) });
      if (!res.ok) throw new Error('Erro servidor');
      setMensagem({ tipo: 'sucesso', texto: 'Sucesso!' }); setTicker(''); setQuantidade(''); setPrecoCompra(''); setDataCompra(''); onSuccess();
    } catch (error) { setMensagem({ tipo: 'erro', texto: error.message }); } finally { setEnviando(false); }
  };

  return (
    <>
      <p style={{color: '#555', marginTop: '0rem'}}>Nota: Insira valores em **USD ($)**.</p>
      <form className="form-transacao" onSubmit={handleSubmit}>
        <div className="form-grupo-tipo">
          <input type="radio" id="c" name="t" value="COMPRA" checked={tipo === 'COMPRA'} onChange={(e) => setTipo(e.target.value)} /><label htmlFor="c">Compra</label>
          <input type="radio" id="v" name="t" value="VENDA" checked={tipo === 'VENDA'} onChange={(e) => setTipo(e.target.value)} /><label htmlFor="v">Venda</label>
        </div>
        <div className="form-grupo"><label>Ticker</label><input type="text" value={ticker} onChange={(e) => setTicker(e.target.value)} /></div>
        <div className="form-grupo"><label>Qtd</label><input type="number" step="0.01" value={quantidade} onChange={(e) => setQuantidade(e.target.value)} /></div>
        <div className="form-grupo"><label>{precoLabel}</label><input type="number" step="0.01" value={preco_compra} onChange={(e) => setPrecoCompra(e.target.value)} /></div>
        <div className="form-grupo"><label>Data</label><input type="date" value={data_compra} onChange={(e) => setDataCompra(e.target.value)} /></div>
        <button type="submit" className="form-botao" disabled={enviando}>Salvar</button>
        {mensagem && <div className={`form-mensagem ${mensagem.tipo}`}>{mensagem.texto}</div>}
      </form>
    </>
  );
}

// --- COMPONENTE: UPLOAD ---
function FormularioUpload({ onSuccess }) {
  const [arquivo, setArquivo] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [mensagem, setMensagem] = useState(null);
  const handleFileChange = (e) => { const f = e.target.files ? e.target.files[0] : e.dataTransfer.files[0]; if (f) { setArquivo(f); setMensagem(null); } };
  const handleSubmit = async () => {
    if (!arquivo) return; setEnviando(true); setMensagem(null);
    const fd = new FormData(); fd.append('arquivo', arquivo);
    try {
      const res = await fetch('import.meta.env.VITE_API_URL/api/upload_transacoes', { method: 'POST', body: fd });
      const d = await res.json();
      if (!res.ok) throw new Error(d.erro);
      setMensagem({ tipo: 'sucesso', texto: d.mensagem }); setArquivo(null); onSuccess();
    } catch (e) { setMensagem({ tipo: 'erro', texto: e.message }); } finally { setEnviando(false); }
  };
  return (
    <>
      <p style={{color: '#555', margin: 0}}>CSV/XLSX: ticker, quantidade, preco_compra, data_compra, tipo.</p>
      <label className="upload-area" onDragOver={e=>e.preventDefault()} onDrop={(e)=>{e.preventDefault(); handleFileChange(e)}}>
        <input type="file" accept=".csv,.xlsx" onChange={handleFileChange} />
        <p>{arquivo ? arquivo.name : 'Clique ou arraste aqui'}</p>
      </label>
      <button type="button" className="form-botao" disabled={enviando || !arquivo} onClick={handleSubmit}>{enviando ? '...' : 'Enviar'}</button>
      {mensagem && <div className={`form-mensagem ${mensagem.tipo}`}>{mensagem.texto}</div>}
    </>
  );
}

// --- COMPONENTE: SPLITS ---
function AbaSplits() {
  const [enviando, setEnviando] = useState(false);
  const [mensagem, setMensagem] = useState(null);
  const handleCheck = async () => {
    setEnviando(true);
    try {
      const res = await fetch('import.meta.env.VITE_API_URL/api/processar_splits', { method: 'POST' });
      const d = await res.json();
      setMensagem({ tipo: 'sucesso', texto: d.mensagem });
      setTimeout(() => window.location.reload(), 2000);
    } catch (e) { setMensagem({ tipo: 'erro', texto: 'Erro ao verificar.' }); } finally { setEnviando(false); }
  };
  return (
    <div style={{textAlign: 'center', padding: '1rem'}}>
      <p style={{color: '#555', marginBottom: '1.5rem'}}>Verificar histórico de desdobramentos (splits).</p>
      <button className="form-botao" onClick={handleCheck} disabled={enviando} style={{maxWidth: '300px', margin: '0 auto'}}>{enviando ? '...' : 'Verificar Splits'}</button>
      {mensagem && <div className={`form-mensagem ${mensagem.tipo}`} style={{marginTop: '2rem'}}>{mensagem.texto}</div>}
    </div>
  );
}

// --- PÁGINA ADICIONAR (ATUALIZADA COM ABA TRANSAÇÕES) ---
function PaginaAdicionar({ onSucesso }) {
  const [aba, setAba] = useState('manual');
  return (
    <div className="card">
      <div className="tab-container">
        <button className={`tab-button ${aba==='manual'?'ativo':''}`} onClick={()=>setAba('manual')}>Manual</button>
        <button className={`tab-button ${aba==='upload'?'ativo':''}`} onClick={()=>setAba('upload')}>Upload</button>
        <button className={`tab-button ${aba==='splits'?'ativo':''}`} onClick={()=>setAba('splits')}>Splits</button>
        {/* NOVA ABA */}
        <button className={`tab-button ${aba==='transacoes'?'ativo':''}`} onClick={()=>setAba('transacoes')}>Transações</button>
      </div>

      {aba==='manual' && <FormularioManual onSuccess={onSucesso} />}
      {aba==='upload' && <FormularioUpload onSuccess={onSucesso} />}
      {aba==='splits' && <AbaSplits />}
      {/* CONTEÚDO NOVA ABA */}
      {aba==='transacoes' && <ListaTransacoes onUpdate={onSucesso} />}
    </div>
  );
}


// --- NOVO COMPONENTE: ABA OVERVIEW (MANTIDO) ---
function AbaOverview({ info, priceHistory }) {
  if (!info) return null;
  const fmtNum = (n) => { if (!n) return '-'; if (n >= 1e12) return (n/1e12).toFixed(2)+'T'; if (n >= 1e9) return (n/1e9).toFixed(2)+'B'; if (n >= 1e6) return (n/1e6).toFixed(2)+'M'; return n.toLocaleString(); };
  const fmtPct = (n) => { if (n === null || n === undefined) return '-'; return (n * 100).toFixed(2) + '%'; };
  const getCor = (n) => n >= 0 ? '#10b981' : '#ef4444';

  const chartData = priceHistory ? {
      labels: priceHistory.dates,
      datasets: [{ label: 'Preço (1 Ano)', data: priceHistory.prices, borderColor: '#4f46e5', backgroundColor: (context) => { const ctx = context.chart.ctx; const gradient = ctx.createLinearGradient(0, 0, 0, 300); gradient.addColorStop(0, 'rgba(79, 70, 229, 0.2)'); gradient.addColorStop(1, 'rgba(79, 70, 229, 0)'); return gradient; }, fill: true, tension: 0.4, pointRadius: 0, borderWidth: 2 }]
  } : null;
  const chartOptions = { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, title: { display: false } }, scales: { x: { display: false }, y: { position: 'right', grid: { display: false } } }, interaction: { mode: 'index', intersect: false } };

  return (
    <div className="overview-container">
        <div className="overview-top-section">
             <div className="overview-description">
                <h3>Sobre {info.nome}</h3>
                <p style={{fontSize:'0.9rem', color:'#666', flex: 1}}>{info.descricao?.length > 400 ? info.descricao.substring(0, 400) + '...' : info.descricao}</p>
                <div style={{marginTop:'1rem', paddingTop:'1rem', borderTop:'1px solid #eee', display:'flex', justifyContent:'space-between'}}>
                    <div><span className="metric-label">Setor: </span> <span className="metric-value" style={{fontSize:'0.9rem'}}>{info.setor}</span></div>
                    {info.website && <a href={info.website} target="_blank" rel="noreferrer" style={{color: '#4f46e5', fontSize: '0.9rem'}}>Website &rarr;</a>}
                </div>
            </div>
            <div style={{display:'flex', flexDirection:'column', gap:'1rem'}}>
                <div className="card" style={{height: '250px', padding: '1rem', marginBottom: 0}}>
                    <h3 style={{margin:0, fontSize:'1rem', color: '#333'}}>Histórico de Preço (1 Ano)</h3>
                    <div style={{flex:1, position:'relative', width:'100%', height:'100%'}}>
                        {chartData ? <Line data={chartData} options={chartOptions} /> : <p style={{marginTop:'2rem', color:'#999'}}>Sem dados de gráfico</p>}
                    </div>
                </div>
                <div style={{display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:'0.5rem'}}>
                    <div className="metric-card" style={{padding:'0.5rem'}}><div className="metric-label">Retorno YTD</div><div className="metric-value" style={{color: getCor(info.retornoYTD), fontSize:'1rem'}}>{fmtPct(info.retornoYTD)}</div></div>
                    <div className="metric-card" style={{padding:'0.5rem'}}><div className="metric-label">Retorno 5 Anos</div><div className="metric-value" style={{color: getCor(info.retorno5Y), fontSize:'1rem'}}>{fmtPct(info.retorno5Y)}</div></div>
                    <div className="metric-card" style={{padding:'0.5rem'}}><div className="metric-label">Retorno Máx</div><div className="metric-value" style={{color: getCor(info.retornoMax), fontSize:'1rem'}}>{fmtPct(info.retornoMax)}</div></div>
                </div>
            </div>
        </div>
        <h3 style={{marginBottom: '0.5rem', color:'#333'}}>Indicadores Principais</h3>
        <div className="overview-metrics-grid">
            <div className="metric-card"><div className="metric-label">Market Cap</div><div className="metric-value">{fmtNum(info.marketCap)}</div></div>
            <div className="metric-card"><div className="metric-label">Preço Atual</div><div className="metric-value">${info.preco}</div></div>
            <div className="metric-card"><div className="metric-label">P/L (TTM)</div><div className="metric-value">{info.trailingPE ? info.trailingPE.toFixed(2) : '-'}</div></div>
            <div className="metric-card"><div className="metric-label">EPS (TTM)</div><div className="metric-value">{info.eps ? info.eps.toFixed(2) : '-'}</div></div>
            <div className="metric-card"><div className="metric-label">Div. Yield</div><div className="metric-value">{info.dividendYield ? (info.dividendYield*100).toFixed(2)+'%' : '-'}</div></div>
            <div className="metric-card"><div className="metric-label">Beta</div><div className="metric-value">{info.beta ? info.beta.toFixed(2) : '-'}</div></div>
            <div className="metric-card"><div className="metric-label">Max 52S</div><div className="metric-value">${info.fiftyTwoWeekHigh}</div></div>
            <div className="metric-card"><div className="metric-label">Min 52S</div><div className="metric-value">${info.fiftyTwoWeekLow}</div></div>
        </div>
    </div>
  );
}

// --- TOOLTIP FLUTUANTE ---
function GraficoTooltip({ dados, titulo, labels, position }) {
    if (!dados || !position) return null;
    const chartData = { labels: labels, datasets: [{ label: titulo, data: dados, backgroundColor: dados.map(v => v >= 0 ? 'rgba(79, 70, 229, 0.6)' : 'rgba(239, 68, 68, 0.6)'), borderRadius: 3 }] };
    const chartOptions = { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, title: { display: false } }, scales: { x: { ticks: { font: { size: 9 }, color: '#666' }, grid: { display: false } }, y: { ticks: { display: false }, grid: { display: false } } } };
    return (<div className="chart-tooltip-container" style={{ top: position.y, left: position.x }}><div className="chart-tooltip-title">{titulo}</div><div style={{ height: '160px', width: '100%' }}><Bar data={chartData} options={chartOptions} /></div></div>);
}

// --- PÁGINA DE ANÁLISE ---
function PaginaAnalise() {
  const [tickerBusca, setTickerBusca] = useState('');
  const [dadosFundamentos, setDadosFundamentos] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [aba, setAba] = useState('overview');
  const [periodo, setPeriodo] = useState('annual');
  const [tooltipData, setTooltipData] = useState(null); 
  const [tooltipPos, setTooltipPos] = useState(null);  

  const formatarNumero = (num) => {
    if (num === null || num === undefined) return '-';
    if (Math.abs(num) >= 1e9) return (num / 1e9).toFixed(2) + 'B';
    if (Math.abs(num) >= 1e6) return (num / 1e6).toFixed(2) + 'M';
    return num.toLocaleString('en-US');
  };

  const handleBusca = async (e, pForcado) => {
    if(e) e.preventDefault();
    const p = pForcado || periodo;
    if(!tickerBusca) return;
    setLoading(true); setError(null);
    try { const res = await fetch(`import.meta.env.VITE_API_URL/api/fundamentos?ticker=${tickerBusca}&periodo=${p}`); if(!res.ok) throw new Error('Erro API'); const d = await res.json(); setDadosFundamentos(d); setAba('overview'); } catch(err) { setError(err.message); setDadosFundamentos(null); } finally { setLoading(false); }
  };

  const alterarPeriodo = (novoPeriodo) => { setPeriodo(novoPeriodo); if (tickerBusca) handleBusca(null, novoPeriodo); };
  const handleMouseEnter = (e, metrica, valores) => {
      const labels = [...dadosFundamentos[aba].datas].reverse();
      const dataValues = [...valores].reverse();
      const tituloTraduzido = METRIC_TRANSLATIONS[metrica] || metrica; 
      setTooltipData({ titulo: tituloTraduzido, valores: dataValues, labels: labels });
      calcularPosicaoTooltip(e);
  };
  const handleMouseMove = (e) => { calcularPosicaoTooltip(e); };
  const calcularPosicaoTooltip = (e) => {
      const alturaTooltip = 240; const margemSeguranca = 20; const alturaJanela = window.innerHeight;
      let topPos = e.clientY + 15;
      if (e.clientY + alturaTooltip + margemSeguranca > alturaJanela) { topPos = e.clientY - alturaTooltip - 10; }
      setTooltipPos({ x: e.clientX + 15, y: topPos });
  };
  const handleMouseLeave = () => { setTooltipData(null); setTooltipPos(null); };

  return (
    <div>
      {tooltipData && tooltipPos && <GraficoTooltip dados={tooltipData.valores} labels={tooltipData.labels} titulo={tooltipData.titulo} position={tooltipPos} />}
      <div className="analise-header">
        <div className="analise-info">{dadosFundamentos ? <><h2>{dadosFundamentos.info.nome} ({tickerBusca.toUpperCase()})</h2><p>{dadosFundamentos.info.setor} | {dadosFundamentos.info.industria} | ${dadosFundamentos.info.preco}</p></> : <h2>Pesquisar Empresa</h2>}</div>
        <form className="analise-search" onSubmit={handleBusca}><input type="text" className="filtro-select" value={tickerBusca} onChange={e=>setTickerBusca(e.target.value)} placeholder="Ex: AAPL"/><button className="form-botao" style={{margin:0}}>Buscar</button></form>
      </div>
      {dadosFundamentos && aba !== 'overview' && <div style={{display:'flex', gap:'0.5rem', marginBottom:'1rem'}}>{['annual','quarterly','ttm'].map(p => <button key={p} className={`filtro-periodo button ${periodo===p?'ativo':''}`} onClick={()=>{setPeriodo(p); handleBusca(null, p)}}>{p.toUpperCase()}</button>)}</div>}
      {loading && <div className="card">Carregando...</div>} {error && <div className="card" style={{color:'red'}}>Erro: {error}</div>}
      {dadosFundamentos && !loading && (
           <div className="card">
               <div className="tab-container">{['overview','income_statement','balance_sheet','cash_flow'].map(t => <button key={t} className={`tab-button ${aba===t?'ativo':''}`} onClick={()=>setAba(t)}>{t.replace('_',' ').toUpperCase()}</button>)}</div>
               {aba === 'overview' ? <AbaOverview info={dadosFundamentos.info} priceHistory={dadosFundamentos.price_history} /> : 
                   <div className="tabela-container-scroll"><table className="tabela-fundamentos"><thead><tr><th>Métrica</th>{dadosFundamentos[aba].datas.map((d,i)=><th key={i}>{d}</th>)}</tr></thead><tbody>{dadosFundamentos[aba].dados.map((l,i)=><tr key={i}><td style={{cursor:'pointer'}} onMouseMove={e=>handleMove(e,l.metrica,l.valores)} onMouseLeave={()=>{setTooltipData(null)}} onMouseEnter={e=>handleMouseEnter(e,l.metrica,l.valores)}>{METRIC_TRANSLATIONS[l.metrica]||l.metrica} 📊</td>{l.valores.map((v,j)=><td key={j} style={{color:(v<0)?'#ef4444':'inherit'}}>{formatarNumero(v)}</td>)}</tr>)}</tbody></table></div>
               }
           </div>
      )}
    </div>
  );
}

// --- DASHBOARD (MANTIDO) ---
function Dashboard({ moeda, onRefetch }) {
  const [portfolio, setPortfolio] = useState([]);
  const [loadingPortfolio, setLoadingPortfolio] = useState(true); 
  const [errorPortfolio, setErrorPortfolio] = useState(null);
  const [performanceData, setPerformanceData] = useState(null);
  const [loadingPerformance, setLoadingPerformance] = useState(true);
  const [errorPerformance, setErrorPerformance] = useState(null);
  const [periodo, setPeriodo] = useState('30d');
  const [criterioOrdenacao, setCriterioOrdenacao] = useState('percent_desc');
  
  const [resumoCarteira, setResumoCarteira] = useState({ valorTotal: 0, lucroTotal: 0, lucroTotalPercent: 0, lucroHoje: 0, lucroHojePercent: 0 });
  const [resumoDividendos, setResumoDividendos] = useState({ total: 0, ano: 0 });

  const periodos = [ { label: '1S', valor: '7d' }, { label: '1M', valor: '30d' }, { label: '3M', valor: '90d' }, { label: 'YTD', valor: 'ytd' }, { label: '5A', valor: '5y' } ];
  const simboloMoeda = moeda === 'BRL' ? 'R$' : '$';
  const coresGrafico = [ 'rgba(54, 162, 235, 0.7)', 'rgba(255, 99, 132, 0.7)', 'rgba(255, 206, 86, 0.7)', 'rgba(75, 192, 192, 0.7)', 'rgba(153, 102, 255, 0.7)', 'rgba(255, 159, 64, 0.7)', '#C9CBCF' ];

  useEffect(() => {
    async function fetchPortfolio() {
      setLoadingPortfolio(true);
      try {
        const response = await fetch(`import.meta.env.VITE_API_URL/api/portfolio?moeda=${moeda}`);
        if (!response.ok) throw new Error(`Erro HTTP!`);
        const data = await response.json(); setPortfolio(data);
        let totalValor = 0, totalCusto = 0, totalLucro = 0, totalDivs = 0, totalDivsAno = 0, totalLucroHoje = 0, custoParaHoje = 0;
        data.forEach(ativo => {
          totalValor += ativo.valor_atual; totalCusto += (ativo.valor_atual - ativo.lucro_prejuizo); totalLucro += ativo.lucro_prejuizo; totalDivs += ativo.dividendos_total || 0; totalDivsAno += ativo.dividendos_ano || 0; totalLucroHoje += ativo.lucro_dia || 0; custoParaHoje += (ativo.valor_atual - (ativo.lucro_dia || 0));
        });
        const totalLucroPercent = (totalCusto > 0) ? (totalLucro / totalCusto * 100) : 0;
        const totalHojePercent = (custoParaHoje > 0) ? (totalLucroHoje / custoParaHoje * 100) : 0;
        setResumoCarteira({ valorTotal: totalValor, lucroTotal: totalLucro, lucroTotalPercent: totalLucroPercent, lucroHoje: totalLucroHoje, lucroHojePercent: totalHojePercent });
        setResumoDividendos({ total: totalDivs, ano: totalDivsAno });
      } catch (e) { setErrorPortfolio(e.message); } finally { setLoadingPortfolio(false); }
    }
    fetchPortfolio();
  }, [moeda, onRefetch]);

  useEffect(() => {
    async function fetchPerformance() {
      setLoadingPerformance(true);
      try {
        const response = await fetch(`import.meta.env.VITE_API_URL/api/portfolio/performance?periodo=${periodo}`);
        if (!response.ok) throw new Error(`Erro HTTP!`);
        const data = await response.json(); setPerformanceData(data);
      } catch (e) { setErrorPerformance(e.message); } finally { setLoadingPerformance(false); }
    }
    fetchPerformance();
  }, [periodo, onRefetch]);

  const portfolioOrdenado = [...portfolio].sort((a, b) => b.percent_carteira - a.percent_carteira);
  const mixedDoughnutData = {
    labels: portfolioOrdenado.map(ativo => ativo.ticker),
    datasets: [ { label: 'Distribuição (%)', data: portfolioOrdenado.map(ativo => parseFloat(ativo.percent_carteira.toFixed(1))), backgroundColor: coresGrafico, borderWidth: 1, weight: 20 }, { label: 'Dividendos ($)', data: portfolioOrdenado.map(ativo => parseFloat(ativo.dividendos_total.toFixed(2))), backgroundColor: coresGrafico, borderWidth: 1, weight: 10 } ],
  };
  const mixedDoughnutOptions = {
    responsive: true, maintainAspectRatio: false, cutout: '40%',
    plugins: { legend: { display: false }, title: { display: false }, tooltip: { callbacks: { label: (ctx) => ctx.datasetIndex === 0 ? `${ctx.label}: ${ctx.raw}%` : `${ctx.label}: ${simboloMoeda}${ctx.raw}` } } },
  };
  const lineChartData = {
    labels: performanceData ? performanceData.labels : [], 
    datasets: [ { label: 'Retorno (com Dividendos)', data: performanceData ? performanceData.carteira_total : [], borderColor: '#10b981', backgroundColor: 'rgba(16, 185, 129, 0.2)', fill: true, tension: 0.2, pointRadius: 0, order: 1 }, { label: 'Retorno Bruto', data: performanceData ? performanceData.carteira : [], borderColor: 'rgba(54, 162, 235, 0.8)', backgroundColor: 'transparent', fill: false, tension: 0.2, pointRadius: 0, borderWidth: 2, order: 2 }, { label: 'S&P 500', data: performanceData ? performanceData.spy : [], borderColor: 'rgba(255, 99, 132, 0.8)', backgroundColor: 'transparent', fill: false, tension: 0.2, pointRadius: 0, borderWidth: 2, borderDash: [5, 5], order: 3 } ]
  };
  const lineChartOptions = {
    responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
    plugins: { legend: { position: 'top', labels: { color: '#333', usePointStyle: true } }, title: { display: false }, tooltip: { backgroundColor: 'rgba(0,0,0,0.8)', callbacks: { title: (c) => c[0].label, label: (c) => `${c.dataset.label}: ${c.raw.toFixed(2)}%` } } },
    scales: { y: { ticks: { color: '#333', callback: (v) => v + '%' }, grid: { color: '#e0e0e0' } }, x: { ticks: { color: '#333' }, grid: { display: false } } }
  };
  const getPortfolioOrdenadoTabela = () => {
    const dados = [...portfolio];
    switch (criterioOrdenacao) { case 'percent_desc': return dados.sort((a, b) => b.percent_carteira - a.percent_carteira); case 'divs_desc': return dados.sort((a, b) => b.dividendos_total - a.dividendos_total); case 'valor_desc': return dados.sort((a, b) => b.valor_atual - a.valor_atual); case 'lucro_desc': return dados.sort((a, b) => b.lucro_prejuizo - a.lucro_prejuizo); case 'ticker_asc': return dados.sort((a, b) => a.ticker.localeCompare(b.ticker)); default: return dados; }
  };
  const portfolioTabela = getPortfolioOrdenadoTabela();

  if (loadingPortfolio && portfolio.length === 0) return <div className="card">A carregar dashboard...</div>;
  if (errorPortfolio) return <div className="card">Erro: {errorPortfolio}</div>;

  return (
    <>
      <div className="dashboard-header-resumo">
        <div className="filtro-periodo"> {periodos.map((p) => ( <button key={p.valor} className={periodo === p.valor ? 'ativo' : ''} onClick={() => setPeriodo(p.valor)}>{p.label}</button> ))} </div>
        <div className="resumo-carteira">
            <h2>Portfólio Pessoal</h2>
            <p className="valor-total">{simboloMoeda} {resumoCarteira.valorTotal.toFixed(2)}</p>
            <p className={`detalhe-lucro ${resumoCarteira.lucroHoje >= 0 ? 'valor-positivo' : 'valor-negativo'}`}> <span className="icone-lucro">{resumoCarteira.lucroHoje >= 0 ? '↑' : '↓'}</span> {resumoCarteira.lucroHojePercent.toFixed(2)}% ({simboloMoeda} {resumoCarteira.lucroHoje.toFixed(2)}) hoje </p>
            <p className={`detalhe-lucro ${resumoCarteira.lucroTotal >= 0 ? 'valor-positivo' : 'valor-negativo'}`}> <span className="icone-lucro">{resumoCarteira.lucroTotal >= 0 ? '↑' : '↓'}</span> {resumoCarteira.lucroTotalPercent.toFixed(2)}% ({simboloMoeda} {resumoCarteira.lucroTotal.toFixed(2)}) no total </p>
        </div>
      </div>
      <div className="layout-grid">
        <div className="card" style={{ gridColumn: '1 / 2' }}> {loadingPerformance ? <div className="chart-fill">A atualizar...</div> : <div className="chart-fill"><Line options={lineChartOptions} data={lineChartData} /></div>} </div>
        <div className="card" style={{ gridColumn: '2 / 3' }}>
           <h3 style={{fontSize: '1rem', color: '#333', textAlign: 'center', marginBottom: '0.5rem'}}>Carteira e Dividendos</h3>
           <div className="donut-container"> <div className="chart-fill"><Doughnut data={mixedDoughnutData} options={mixedDoughnutOptions} /></div> <div className="donut-center-text"> <span className="label">Dividendos Recebidos</span> <span className="total">{simboloMoeda}{resumoDividendos.total.toFixed(0)}</span> <span className="sub-valor">+{simboloMoeda}{resumoDividendos.ano.toFixed(0)} (Ano)</span> </div> </div>
        </div>
        <div className="card" style={{ gridColumn: '1 / 3' }}>
          <div className="card-header-filtro"> <h2 style={{color: '#333'}}>Meus Ativos</h2> <select className="filtro-select" value={criterioOrdenacao} onChange={(e) => setCriterioOrdenacao(e.target.value)}> <option value="percent_desc">Maior % Carteira</option> <option value="divs_desc">Maior Dividendo</option> <option value="valor_desc">Maior Valor</option> <option value="lucro_desc">Maior Lucro</option> </select> </div>
          <table className="tabela-ativos">
            <thead> <tr> <th>Ativo</th><th>Qtd</th><th>Custo Médio</th><th>Preço Atual</th><th>Valor Atual</th><th>Retorno Dia</th><th>Dividendos Recebidos</th><th>Lucro/Prej.</th><th>%</th> </tr> </thead>
            <tbody>
              {portfolioTabela.map((ativo) => (
                <tr key={ativo.ticker}>
                  <td><strong>{ativo.ticker}</strong></td> <td>{ativo.quantidade.toFixed(2)}</td> <td>{simboloMoeda} {ativo.custo_medio.toFixed(2)}</td> <td>{simboloMoeda} {ativo.preco_atual.toFixed(2)}</td> <td><strong>{simboloMoeda} {ativo.valor_atual.toFixed(2)}</strong></td>
                  <td className={ativo.lucro_dia >= 0 ? 'valor-positivo' : 'valor-negativo'}> {simboloMoeda} {ativo.lucro_dia ? ativo.lucro_dia.toFixed(2) : '0.00'} ({ativo.lucro_dia_percent ? ativo.lucro_dia_percent.toFixed(1) : '0.0'}%) </td>
                  <td style={{color: '#10b981', fontWeight: 500}}>+{simboloMoeda} {ativo.dividendos_total.toFixed(2)}</td>
                  <td className={ativo.lucro_prejuizo >= 0 ? 'valor-positivo' : 'valor-negativo'}> {simboloMoeda} {ativo.lucro_prejuizo.toFixed(2)} ({ativo.lucro_prejuizo_percent.toFixed(1)}%) </td>
                  <td>{ativo.percent_carteira.toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

// --- COMPONENTE PRINCIPAL: APP ---
function App() {
  const [paginaAtiva, setPaginaAtiva] = useState('portfolio');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true); 
  const [refetchKey, setRefetchKey] = useState(0); 
  const [moeda, setMoeda] = useState('USD'); 
  const handleSuccess = () => { setPaginaAtiva('portfolio'); setRefetchKey(k => k + 1); };
  const toggleMoeda = () => { setMoeda(m => (m === 'USD' ? 'BRL' : 'USD')); setRefetchKey(k => k + 1); };
  
  return (
    <div className="app-layout">
      <Sidebar isSidebarOpen={isSidebarOpen} setIsSidebarOpen={setIsSidebarOpen} paginaAtiva={paginaAtiva} setPaginaAtiva={setPaginaAtiva} />
      <div className={`app-container ${isSidebarOpen ? '' : 'recolhida'}`}>
        {paginaAtiva !== 'analise' && (
            <div className="filtros-container" style={{marginBottom: '1rem'}}>
              <div>{paginaAtiva === 'portfolio' ? <h1>Meu Dashboard</h1> : <h1>Transações</h1>}</div>
              <div className="filtro-moeda"><label>USD / BRL</label><label className="switch"><input type="checkbox" checked={moeda === 'BRL'} onChange={toggleMoeda} /><span className="slider"></span></label></div>
            </div>
        )}
        {paginaAtiva === 'portfolio' && <Dashboard key={refetchKey} moeda={moeda} onRefetch={refetchKey} />}
        {paginaAtiva === 'analise' && <PaginaAnalise />}
        {paginaAtiva === 'adicionar' && <PaginaAdicionar onSucesso={handleSuccess} />}
      </div> 
    </div> 
  );
}

export default App;