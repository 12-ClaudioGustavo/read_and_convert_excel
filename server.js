const express = require('express');
const multer = require('multer');
const xlsx = require('xlsx');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Configuração do Multer para upload de arquivos
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = './uploads';
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir);
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + '-' + file.originalname);
  }
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = ['.txt', '.csv'];
  const ext = path.extname(file.originalname).toLowerCase();
  if (allowedTypes.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error('Apenas arquivos .txt ou .csv são permitidos'), false);
  }
};

const upload = multer({ storage, fileFilter });

// Classe para processamento de pessoas
class ProcessadorPessoas {
  constructor() {
    this.registrosValidos = [];
    this.erros = [];
    this.cabecalhos = ['Nome', 'Gênero', 'Data de Nascimento', 'Turma'];
  }

  validarData(dataStr) {
    const regex = /^\d{4}-\d{2}-\d{2}$/;
    if (!regex.test(dataStr)) return false;
    const data = new Date(dataStr);
    return data instanceof Date && !isNaN(data);
  }

  validarGenero(genero) {
    return genero.toUpperCase() === 'M' || genero.toUpperCase() === 'F';
  }

  validarTurma(turma) {
    // Aceita qualquer turma (A, B, C, D, etc.)
    return turma && turma.trim().length > 0;
  }

  processarLinha(linha, numLinha) {
    linha = linha.trim();
    if (!linha) return null;

    // Divide por tabs primeiro
    let partes = linha.split('\t').map(p => p.trim()).filter(p => p);
    
    // Se tiver 3 partes, a última contém "Data Turma" separados por espaço
    if (partes.length === 3) {
      const ultimaParte = partes[2];
      // Tenta separar data (yyyy-mm-dd) do resto
      const matchData = ultimaParte.match(/^(\d{4}-\d{2}-\d{2})\s*(.*)$/);
      if (matchData) {
        const data = matchData[1];
        const turma = matchData[2].trim();
        partes = [partes[0], partes[1], data, turma];
      }
    }

    // Se ainda tiver mais de 4 partes, tenta juntar as partes do nome
    if (partes.length > 4) {
      const nomeParts = partes.slice(0, -3);
      const genero = partes[partes.length - 3];
      const dataNasc = partes[partes.length - 2];
      const turma = partes[partes.length - 1];
      partes = [nomeParts.join(' '), genero, dataNasc, turma];
    }

    // Verifica se temos menos de 4 partes (dados incompletos)
    if (partes.length < 4) {
      this.erros.push(`Linha ${numLinha}: Dados incompletos - encontrado ${partes.length} campo(s) de 4 necessários`);
      return null;
    }

    if (partes.length !== 4) {
      this.erros.push(`Linha ${numLinha}: Formato inválido - esperado 4 campos, encontrado ${partes.length}`);
      return null;
    }

    const [nome, genero, dataNasc, turma] = partes;

    if (!this.validarGenero(genero)) {
      this.erros.push(`Linha ${numLinha}: Gênero inválido '${genero}' - deve ser M ou F`);
      return null;
    }

    if (!this.validarData(dataNasc)) {
      this.erros.push(`Linha ${numLinha}: Data inválida '${dataNasc}' - deve estar no formato yyyy-mm-dd`);
      return null;
    }

    if (!this.validarTurma(turma)) {
      this.erros.push(`Linha ${numLinha}: Turma inválida '${turma}' - deve ser A, B ou C`);
      return null;
    }

    return {
      nome: nome.trim(),
      genero: genero.toUpperCase(),
      dataNascimento: dataNasc,
      turma: turma.toUpperCase()
    };
  }

  processarArquivo(caminhoArquivo) {
    this.registrosValidos = [];
    this.erros = [];

    const conteudo = fs.readFileSync(caminhoArquivo, 'utf-8');
    const linhas = conteudo.split('\n');

    linhas.forEach((linha, index) => {
      const numLinha = index + 1;
      const registro = this.processarLinha(linha, numLinha);
      if (registro) {
        this.registrosValidos.push(registro);
      }
    });

    // Ordenar por nome
    this.registrosValidos.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

    return {
      registros: this.registrosValidos,
      erros: this.erros,
      totalValidos: this.registrosValidos.length,
      totalErros: this.erros.length
    };
  }

  gerarExcel() {
    if (this.registrosValidos.length === 0) {
      throw new Error('Nenhum registro válido para gerar Excel');
    }

    const dados = [
      this.cabecalhos,
      ...this.registrosValidos.map(r => [r.nome, r.genero, r.dataNascimento, r.turma])
    ];

    const ws = xlsx.utils.aoa_to_sheet(dados);
    const wb = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(wb, ws, 'Pessoas');

    return wb;
  }
}

// Rotas
app.post('/api/processar', upload.single('arquivo'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Nenhum arquivo enviado' });
    }

    const processador = new ProcessadorPessoas();
    const resultado = processador.processarArquivo(req.file.path);

    // Limpar arquivo temporário
    fs.unlinkSync(req.file.path);

    res.json(resultado);
  } catch (error) {
    console.error('Erro no processamento:', error);
    res.status(500).json({ error: 'Erro ao processar arquivo' });
  }
});

app.post('/api/download-excel', upload.single('arquivo'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Nenhum arquivo enviado' });
    }

    const processador = new ProcessadorPessoas();
    processador.processarArquivo(req.file.path);

    if (processador.registrosValidos.length === 0) {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ error: 'Nenhum registro válido para gerar Excel' });
    }

    const wb = processador.gerarExcel();
    
    // Gerar buffer do Excel
    const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
    
    // Limpar arquivo temporário
    fs.unlinkSync(req.file.path);

    // Configurar headers para download
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="pessoas_processadas_${Date.now()}.xlsx"`);
    
    res.send(buffer);
  } catch (error) {
    console.error('Erro ao gerar Excel:', error);
    res.status(500).json({ error: 'Erro ao gerar Excel' });
  }
});

// Rota de health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'Servidor funcionando!' });
});

// Tratamento de erros
app.use((error, req, res, next) => {
  console.error('Erro:', error);
  res.status(500).json({ error: error.message || 'Erro interno do servidor' });
});

app.listen(PORT, () => {
  console.log(`🚀 Servidor rodando na porta ${PORT}`);
  console.log(`📁 Acesse: http://localhost:${PORT}`);
});
