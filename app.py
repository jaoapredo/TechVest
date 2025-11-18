import os
import yfinance as yf
import datetime
import pandas as pd
import math 
from flask import Flask, request, jsonify
from flask_sqlalchemy import SQLAlchemy
from flask_cors import CORS

# --- Configuração ---
basedir = os.path.abspath(os.path.dirname(__file__))
app = Flask(__name__)
CORS(app) 
database_url = os.environ.get('DATABASE_URL')

if database_url and database_url.startswith("postgres://"):
    # Correção para o SQLAlchemy (o Render usa postgres:// mas a lib pede postgresql://)
    database_url = database_url.replace("postgres://", "postgresql://", 1)

app.config['SQLALCHEMY_DATABASE_URI'] = database_url or 'sqlite:///' + os.path.join(basedir, 'database.db')
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

db = SQLAlchemy(app)

# --- Modelo de Dados ---
class Transacao(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    ticker = db.Column(db.String(10), nullable=False)
    quantidade = db.Column(db.Float, nullable=False)
    preco_compra = db.Column(db.Float, nullable=False) 
    data_compra = db.Column(db.String(10), nullable=False)
    tipo = db.Column(db.String(10), nullable=False, default='COMPRA')
    data_ultimo_check = db.Column(db.String(10), nullable=True) 

    def to_dict(self):
        return { 'id': self.id, 'ticker': self.ticker, 'quantidade': self.quantidade,
                 'preco_compra': self.preco_compra, 'data_compra': self.data_compra,
                 'tipo': self.tipo }

# --- Funções Auxiliares ---
def clean_data(data):
    if isinstance(data, dict): return {k: clean_data(v) for k, v in data.items()}
    elif isinstance(data, list): return [clean_data(v) for v in data]
    elif isinstance(data, float):
        if math.isnan(data) or math.isinf(data): return None
    return data

def formatar_dataframe_financeiro(df, is_ttm=False, ordem_prioridade=None):
    if df.empty: return {'datas': [], 'dados': []}
    if ordem_prioridade:
        chaves_existentes = [k for k in ordem_prioridade if k in df.index]
        chaves_restantes = [k for k in df.index if k not in chaves_existentes]
        df = df.loc[chaves_existentes + chaves_restantes]

    if is_ttm: datas_formatadas = ['TTM']
    else:
        datas_formatadas = []
        for data in df.columns:
            if isinstance(data, pd.Timestamp) or isinstance(data, datetime.datetime):
                datas_formatadas.append(data.strftime('%Y-%m-%d'))
            else: datas_formatadas.append(str(data))
    dados_lista = []
    df = df.where(pd.notnull(df), None)
    for metrica, linha in df.iterrows():
        valores_limpos = [None if (isinstance(x, float) and math.isnan(x)) else x for x in linha.tolist()]
        dados_lista.append({ 'metrica': str(metrica), 'valores': valores_limpos })
    return {'datas': datas_formatadas, 'dados': dados_lista}

def get_taxa_cambio(moeda_de="USD", moeda_para="BRL"):
    if moeda_para == "USD": return 1.0
    try: return float(yf.Ticker(f"{moeda_para}=X").history(period="1d")['Close'].iloc[-1])
    except: return 1.0

def get_dados_cotacao(ticker):
    try:
        hist = yf.Ticker(ticker).history(period="5d")
        if len(hist) < 2:
            ultimo = hist['Close'].iloc[-1]
            return {'atual': float(ultimo), 'anterior': float(ultimo)}
        preco_atual = hist['Close'].iloc[-1]
        preco_anterior = hist['Close'].iloc[-2] 
        return {'atual': float(preco_atual), 'anterior': float(preco_anterior)}
    except: return None

def get_historico_ativo(ticker, periodo="30d"):
    map_periodo = { "7d": "7d", "30d": "1mo", "90d": "3mo", "ytd": "ytd", "5y": "5y" }
    try:
        hist = yf.Ticker(ticker).history(period=map_periodo.get(periodo, "1mo"))
        if hist.empty: return None
        if 'Dividends' not in hist.columns: hist['Dividends'] = 0.0
        return {
            'datas': hist.index.map(lambda x: int(x.timestamp())).tolist(),
            'precos': hist['Close'].tolist(),
            'dividendos': hist['Dividends'].tolist()
        }
    except: return None

# NOVA FUNÇÃO: Calcula Retornos (YTD, 5Y, Max)
def calcular_retornos(tk):
    try:
        # Busca histórico máximo (apenas fechamento)
        hist = tk.history(period="max")['Close']
        if hist.empty: return {}
        
        atual = hist.iloc[-1]
        hoje = datetime.datetime.now()
        
        # YTD
        ano_atual = hoje.year
        # Pega o primeiro dado do ano atual
        ytd_hist = hist[hist.index.year == ano_atual]
        ytd = ((atual / ytd_hist.iloc[0]) - 1) if not ytd_hist.empty else None
        
        # 5 Anos
        # Data de 5 anos atrás
        data_5y = (hoje - datetime.timedelta(days=5*365)).strftime('%Y-%m-%d')
        # Pega dados a partir dessa data
        hist_5y = hist[hist.index >= data_5y]
        retorno_5y = ((atual / hist_5y.iloc[0]) - 1) if not hist_5y.empty else None
        
        # Max
        retorno_max = ((atual / hist.iloc[0]) - 1)
        
        return { 'ytd': ytd, '5y': retorno_5y, 'max': retorno_max }
    except Exception as e:
        print(f"Erro retornos: {e}")
        return {}

def get_price_history_overview(ticker):
    try:
        hist = yf.Ticker(ticker).history(period="1y")
        if hist.empty: return None
        return {
            'dates': hist.index.strftime('%Y-%m-%d').tolist(),
            'prices': hist['Close'].tolist()
        }
    except: return None

def normalizar_para_percent(lista_valores):
    if not lista_valores: return []
    valor_base = lista_valores[0]
    if valor_base == 0: return [0] * len(lista_valores)
    return [((valor / valor_base) - 1.0) * 100 for valor in lista_valores]

# --- Listas de Ordem ---
ORDEM_DRE = ["Total Revenue", "Operating Revenue", "Cost Of Revenue", "Gross Profit", "Operating Expense", "Selling General And Administration", "Research And Development", "Operating Income", "Net Non Operating Interest Income Expense", "Other Income Expense", "Pretax Income", "Tax Provision", "Net Income", "Net Income Common Stockholders", "Basic EPS", "Diluted EPS", "EBITDA"]
ORDEM_BALANCO = ["Total Assets", "Current Assets", "Cash And Cash Equivalents", "Inventory", "Total Non Current Assets", "Net PPE", "Goodwill", "Total Liabilities Net Minority Interest", "Current Liabilities", "Accounts Payable", "Total Non Current Liabilities Net Minority Interest", "Long Term Debt", "Stockholders Equity", "Retained Earnings"]
ORDEM_FLUXO = ["Operating Cash Flow", "Net Income From Continuing Operations", "Depreciation And Amortization", "Investing Cash Flow", "Capital Expenditure", "Net PPE Purchase And Sale", "Financing Cash Flow", "Long Term Debt Issuance", "Long Term Debt Payments", "End Cash Position", "Free Cash Flow"]


# --- ROTAS ---

@app.route('/api/fundamentos', methods=['GET'])
def get_fundamentos():
    ticker = request.args.get('ticker')
    periodo = request.args.get('periodo', 'annual') 
    
    if not ticker: return jsonify({'erro': 'Ticker é obrigatório'}), 400
    try:
        tk = yf.Ticker(ticker.upper())
        info_raw = tk.info
        
        if periodo == 'quarterly' or periodo == 'ttm':
            dre = tk.quarterly_financials
            balanco = tk.quarterly_balance_sheet
            fluxo = tk.quarterly_cashflow
        else:
            dre = tk.financials
            balanco = tk.balance_sheet
            fluxo = tk.cashflow
            
        if periodo == 'ttm' and len(dre.columns) >= 4:
            dre = dre.iloc[:, :4].sum(axis=1).to_frame(name='TTM')
            fluxo = fluxo.iloc[:, :4].sum(axis=1).to_frame(name='TTM')
            balanco = balanco.iloc[:, :1]

        if dre.empty and balanco.empty: return jsonify({'erro': 'Dados não encontrados'}), 404

        price_history = get_price_history_overview(ticker.upper())
        
        # CALCULAR RETORNOS ADICIONAIS
        retornos = calcular_retornos(tk)

        is_ttm_mode = (periodo == 'ttm')
        resposta_raw = {
            'info': {
                'nome': info_raw.get('longName', ticker),
                'setor': info_raw.get('sector', '-'),
                'industria': info_raw.get('industry', '-'),
                'preco': info_raw.get('currentPrice', 0),
                'descricao': info_raw.get('longBusinessSummary', 'Sem descrição.'),
                'marketCap': info_raw.get('marketCap'),
                'trailingPE': info_raw.get('trailingPE'),
                'dividendYield': info_raw.get('dividendYield'),
                'beta': info_raw.get('beta'),
                'fiftyTwoWeekHigh': info_raw.get('fiftyTwoWeekHigh'),
                'fiftyTwoWeekLow': info_raw.get('fiftyTwoWeekLow'),
                # Adicionamos os retornos aqui
                'retornoYTD': retornos.get('ytd'),
                'retorno5Y': retornos.get('5y'),
                'retornoMax': retornos.get('max')
            },
            'price_history': price_history,
            'income_statement': formatar_dataframe_financeiro(dre, is_ttm_mode, ORDEM_DRE),
            'balance_sheet': formatar_dataframe_financeiro(balanco, is_ttm_mode, ORDEM_BALANCO),
            'cash_flow': formatar_dataframe_financeiro(fluxo, is_ttm_mode, ORDEM_FLUXO)
        }
        return jsonify(clean_data(resposta_raw))
    except Exception as e:
        return jsonify({'erro': str(e)}), 500

@app.route('/api/processar_splits', methods=['POST'])
def processar_splits():
    try:
        transacoes = Transacao.query.all()
        tickers = set(t.ticker for t in transacoes)
        hoje_str = datetime.datetime.now().strftime('%Y-%m-%d')
        count = 0
        for ticker in tickers:
            try:
                tk = yf.Ticker(ticker)
                splits = tk.splits
                if splits.empty: continue
                splits.index = splits.index.tz_localize(None)
                for t in transacoes:
                    if t.ticker == ticker:
                        if not t.data_ultimo_check: t.data_ultimo_check = t.data_compra
                        dt_check = pd.to_datetime(t.data_ultimo_check)
                        relevant_splits = splits[splits.index > dt_check]
                        if not relevant_splits.empty:
                            fator = relevant_splits.prod()
                            t.quantidade *= fator
                            t.preco_compra /= fator
                            t.data_ultimo_check = hoje_str
                            count += 1
            except: pass
        db.session.commit()
        return jsonify({'mensagem': f'Splits verificados. {count} ajustes.'}), 200
    except Exception as e: return jsonify({'erro': str(e)}), 500

@app.route('/api/transacao', methods=['POST'])
def adicionar_transacao():
    dados = request.json
    nova_transacao = Transacao(ticker=dados['ticker'].upper(), quantidade=dados['quantidade'], preco_compra=dados['preco_compra'], data_compra=dados['data_compra'], tipo=dados.get('tipo', 'COMPRA').upper(), data_ultimo_check=dados['data_compra'])
    db.session.add(nova_transacao); db.session.commit()
    return jsonify({'mensagem': 'Sucesso!'}), 201

# --- ROTA DELETAR TRANSAÇÃO (NOVO) ---
@app.route('/api/transacao/<int:id>', methods=['DELETE'])
def deletar_transacao(id):
    try:
        transacao = Transacao.query.get(id)
        if not transacao:
            return jsonify({'erro': 'Transação não encontrada'}), 404
        
        db.session.delete(transacao)
        db.session.commit()
        return jsonify({'mensagem': 'Transação removida com sucesso!'}), 200
    except Exception as e:
        return jsonify({'erro': str(e)}), 500
    
@app.route('/api/transacoes', methods=['GET'])
def get_transacoes():
    todas_transacoes = Transacao.query.order_by(Transacao.data_compra.desc()).all() # Ordena por data
    lista_resultado = [transacao.to_dict() for transacao in todas_transacoes]
    return jsonify(lista_resultado)

@app.route('/api/upload_transacoes', methods=['POST'])
def upload_transacoes():
    if 'arquivo' not in request.files: return jsonify({'erro': 'Sem ficheiro'}), 400
    file = request.files['arquivo']
    if file.filename == '': return jsonify({'erro': 'Sem nome'}), 400
    try:
        if file.filename.endswith('.csv'): df = pd.read_csv(file, sep=None, engine='python')
        else: df = pd.read_excel(file)
        df.columns = df.columns.str.lower().str.strip()
        novas = []
        for _, row in df.iterrows():
            novas.append(Transacao(ticker=str(row['ticker']).upper(), quantidade=float(row['quantidade']), preco_compra=float(row['preco_compra']), data_compra=str(row['data_compra']), tipo=str(row['tipo']).upper(), data_ultimo_check=str(row['data_compra'])))
        db.session.add_all(novas); db.session.commit()
        return jsonify({'mensagem': f'{len(novas)} importadas!'}), 201
    except Exception as e: return jsonify({'erro': str(e)}), 500

@app.route('/api/portfolio', methods=['GET'])
def get_portfolio():
    moeda = request.args.get('moeda', 'USD')
    taxa_cambio = 1.0
    if moeda == 'BRL': taxa_cambio = get_taxa_cambio("USD", "BRL")
    
    todas_transacoes = Transacao.query.order_by(Transacao.data_compra).all()
    posicoes = {} 
    for t in todas_transacoes:
        if t.ticker not in posicoes: posicoes[t.ticker] = {'quantidade': 0, 'custo_total': 0, 'custo_medio': 0, 'data_primeira_compra': t.data_compra}
        if t.tipo == 'COMPRA':
            nova_qtd = posicoes[t.ticker]['quantidade'] + t.quantidade
            novo_custo = posicoes[t.ticker]['custo_total'] + (t.quantidade * t.preco_compra)
            posicoes[t.ticker]['quantidade'] = nova_qtd
            posicoes[t.ticker]['custo_total'] = novo_custo
            if nova_qtd > 0: posicoes[t.ticker]['custo_medio'] = novo_custo / nova_qtd
            if t.data_compra < posicoes[t.ticker]['data_primeira_compra']: posicoes[t.ticker]['data_primeira_compra'] = t.data_compra
        elif t.tipo == 'VENDA':
            qtd_atual = posicoes[t.ticker]['quantidade']
            custo_medio = posicoes[t.ticker]['custo_medio']
            nova_qtd = max(0, qtd_atual - t.quantidade)
            posicoes[t.ticker]['quantidade'] = nova_qtd
            posicoes[t.ticker]['custo_total'] = nova_qtd * custo_medio
            
    final = []
    ano_atual = datetime.datetime.now().year
    for t, d in posicoes.items():
        if d['quantidade'] < 0.001: continue
        cot = get_dados_cotacao(t)
        pa = cot['atual'] if cot else d['custo_medio']
        pan = cot['anterior'] if cot else d['custo_medio']
        
        divs_total = 0.0
        divs_ano = 0.0
        try:
            tk = yf.Ticker(t)
            h = tk.history(start=d['data_primeira_compra'])
            if 'Dividends' in h.columns:
                 dias = h[h['Dividends']>0]
                 divs_total = (dias['Dividends']*d['quantidade']).sum()
                 divs_ano = (dias[dias.index.year == ano_atual]['Dividends']*d['quantidade']).sum()
        except: pass

        val_atual = d['quantidade'] * pa
        lucro = val_atual - d['custo_total']
        lucro_dia = (pa - pan) * d['quantidade']
        
        final.append({
            'ticker': t, 'quantidade': d['quantidade'],
            'custo_medio': d['custo_medio']*taxa_cambio, 'preco_atual': pa*taxa_cambio,
            'valor_atual': val_atual*taxa_cambio, 'lucro_prejuizo': lucro*taxa_cambio,
            'lucro_prejuizo_percent': (lucro/d['custo_total']*100) if d['custo_total'] else 0,
            'lucro_dia': lucro_dia*taxa_cambio, 
            'lucro_dia_percent': ((pa-pan)/pan*100) if pan else 0,
            'dividendos_total': divs_total*taxa_cambio, 'dividendos_ano': divs_ano*taxa_cambio
        })
    
    final = clean_data(final)
    total = sum(x['valor_atual'] for x in final)
    for x in final: x['percent_carteira'] = (x['valor_atual']/total*100) if total else 0
    return jsonify(final)

@app.route('/api/portfolio/performance', methods=['GET'])
def get_performance():
    periodo = request.args.get('periodo', '30d')
    spy = get_historico_ativo("SPY", periodo)
    if not spy: return jsonify({'erro': 'Erro SPY'}), 500
    carteira_atual = get_portfolio().json
    mapa_qtd = { item['ticker']: item['quantidade'] for item in carteira_atual }
    historicos = {}
    for ticker in mapa_qtd:
        h = get_historico_ativo(ticker, periodo)
        if h: historicos[ticker] = h
    vals_preco, vals_retorno_total, divs_acumulados = [], [], 0.0
    datas = spy['datas']
    for i in range(len(datas)):
        tot_p, divs_dia = 0, 0
        for tic, qtd in mapa_qtd.items():
            if tic in historicos:
                prices = historicos[tic]['precos']
                p = prices[i] if i < len(prices) else prices[-1]
                tot_p += qtd * p
                divs = historicos[tic]['dividendos']
                if i < len(divs) and divs[i]>0: divs_dia += divs[i]*qtd
        divs_acumulados += divs_dia
        vals_preco.append(tot_p)
        vals_retorno_total.append(tot_p + divs_acumulados)
        
    return jsonify(clean_data({
        'labels': [datetime.datetime.fromtimestamp(x).strftime('%d/%m' if periodo != '5y' else '%m/%Y') for x in datas],
        'carteira': normalizar_para_percent(vals_preco),
        'carteira_total': normalizar_para_percent(vals_retorno_total),
        'spy': normalizar_para_percent(spy['precos'])
    }))

if __name__ == '__main__':
    with app.app_context(): db.create_all()
    app.run(debug=True, port=5000)