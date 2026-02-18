class ProcessadorPessoas {
    constructor() {
        this.registrosValidos = [];
        this.erros = [];
        this.cabecalhos = ["Nome", "Gênero", "Data de Nascimento", "Turma"];
        this.arquivoSelecionado = null;
        
        this.inicializarEventos();
    }

    inicializarEventos() {
        const dropZone = document.getElementById('dropZone');
        const fileInput = document.getElementById('fileInput');
        const processBtn = document.getElementById('processBtn');
        const removeFileBtn = document.getElementById('removeFile');
        const downloadBtn = document.getElementById('downloadBtn');

        // Drag and Drop
        dropZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropZone.classList.add('drag-active');
        });

        dropZone.addEventListener('dragleave', (e) => {
            e.preventDefault();
            dropZone.classList.remove('drag-active');
        });

        dropZone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropZone.classList.remove('drag-active');
            
            const files = e.dataTransfer.files;
            if (files.length > 0) {
                this.selecionarArquivo(files[0]);
            }
        });

        // File Input
        fileInput.addEventListener('change', (e) => {
            if (e.target.files.length > 0) {
                this.selecionarArquivo(e.target.files[0]);
            }
        });

        // Process Button
        processBtn.addEventListener('click', () => {
            this.processarArquivo();
        });

        // Remove File Button
        removeFileBtn.addEventListener('click', () => {
            this.removerArquivo();
        });

        // Download Button
        downloadBtn.addEventListener('click', () => {
            this.baixarExcel();
        });

        // Click on drop zone to trigger file input
        dropZone.addEventListener('click', (e) => {
            if (e.target.tagName !== 'INPUT') {
                fileInput.click();
            }
        });
    }

    selecionarArquivo(arquivo) {
        // Validar extensão
        const extensoesValidas = ['.txt', '.csv'];
        const extensao = arquivo.name.substring(arquivo.name.lastIndexOf('.')).toLowerCase();
        
        if (!extensoesValidas.includes(extensao)) {
            this.mostrarAlerta('Por favor, selecione um arquivo .txt ou .csv', 'error');
            return;
        }

        this.arquivoSelecionado = arquivo;
        this.exibirInformacoesArquivo(arquivo);
        document.getElementById('processBtn').disabled = false;
    }

    exibirInformacoesArquivo(arquivo) {
        const fileInfo = document.getElementById('fileInfo');
        const fileName = document.getElementById('fileName');
        const fileSize = document.getElementById('fileSize');

        fileName.textContent = arquivo.name;
        fileSize.textContent = this.formatarTamanho(arquivo.size);
        
        fileInfo.classList.remove('hidden');
    }

    formatarTamanho(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    removerArquivo() {
        this.arquivoSelecionado = null;
        document.getElementById('fileInfo').classList.add('hidden');
        document.getElementById('processBtn').disabled = true;
        document.getElementById('fileInput').value = '';
        this.limparResultados();
    }

    async processarArquivo() {
        if (!this.arquivoSelecionado) return;

        this.limparResultados();
        this.exibirProgresso(true);

        try {
            const conteudo = await this.lerArquivo(this.arquivoSelecionado);
            this.processarConteudo(conteudo);
            this.exibirResultados();
        } catch (error) {
            this.mostrarAlerta('Erro ao processar arquivo: ' + error.message, 'error');
        } finally {
            this.exibirProgresso(false);
        }
    }

    lerArquivo(arquivo) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            
            reader.onload = (e) => {
                resolve(e.target.result);
            };
            
            reader.onerror = (e) => {
                reject(new Error('Falha ao ler o arquivo'));
            };
            
            reader.readAsText(arquivo, 'UTF-8');
        });
    }

    processarConteudo(conteudo) {
        this.registrosValidos = [];
        this.erros = [];
        
        const linhas = conteudo.split('\n');
        const totalLinhas = linhas.length;
        
        linhas.forEach((linha, index) => {
            const numLinha = index + 1;
            
            // Atualizar progresso
            const progresso = Math.round((index + 1) / totalLinhas * 100);
            this.atualizarProgresso(progresso);
            
            const registro = this.processarLinha(linha, numLinha);
            if (registro) {
                this.registrosValidos.push(registro);
            }
        });

        // Ordenar por nome
        this.registrosValidos.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    }

    processarLinha(linha, numLinha) {
        // Remover espaços em branco
        linha = linha.trim();
        
        // Ignorar linhas vazias
        if (!linha) return null;

        // Dividir a linha usando múltiplos espaços como separador
        let partes = linha.split(/\s{2,}/);
        
        // Se ainda tiver mais de 4 partes, tenta juntar as partes do nome
        if (partes.length > 4) {
            const nomeParts = partes.slice(0, -3);
            const genero = partes[partes.length - 3];
            const dataNasc = partes[partes.length - 2];
            const turma = partes[partes.length - 1];
            
            partes = [nomeParts.join(' '), genero, dataNasc, turma];
        }

        // Verificar se temos exatamente 4 partes
        if (partes.length !== 4) {
            this.erros.push(`Linha ${numLinha}: Formato inválido - esperado 4 campos, encontrado ${partes.length}`);
            return null;
        }

        const [nome, genero, dataNasc, turma] = partes;

        // Validações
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
            nome: nome,
            genero: genero.toUpperCase(),
            dataNascimento: dataNasc,
            turma: turma.toUpperCase()
        };
    }

    validarGenero(genero) {
        return genero.toUpperCase() === 'M' || genero.toUpperCase() === 'F';
    }

    validarData(dataStr) {
        const regex = /^\d{4}-\d{2}-\d{2}$/;
        if (!regex.test(dataStr)) return false;
        
        const data = new Date(dataStr);
        return data instanceof Date && !isNaN(data);
    }

    validarTurma(turma) {
        const turmaUpper = turma.toUpperCase();
        return turmaUpper === 'A' || turmaUpper === 'B' || turmaUpper === 'C';
    }

    exibirProgresso(mostrar) {
        const progressContainer = document.getElementById('progressContainer');
        
        if (mostrar) {
            progressContainer.classList.remove('hidden');
            this.atualizarProgresso(0);
        } else {
            progressContainer.classList.add('hidden');
        }
    }

    atualizarProgresso(percentual) {
        const progressBar = document.getElementById('progressBar');
        const progressText = document.getElementById('progressText');
        
        progressBar.style.width = percentual + '%';
        progressText.textContent = percentual + '%';
    }

    exibirResultados() {
        // Estatísticas
        document.getElementById('validCount').textContent = this.registrosValidos.length;
        document.getElementById('errorCount').textContent = this.erros.length;
        document.getElementById('statistics').classList.remove('hidden');

        // Prévia dos dados
        if (this.registrosValidos.length > 0) {
            this.exibirPrevia();
            document.getElementById('preview').classList.remove('hidden');
            document.getElementById('downloadBtn').classList.remove('hidden');
        }

        // Erros
        if (this.erros.length > 0) {
            this.exibirErros();
        }
    }

    exibirPrevia() {
        const previewBody = document.getElementById('previewBody');
        previewBody.innerHTML = '';

        const maxPrevia = Math.min(5, this.registrosValidos.length);
        
        for (let i = 0; i < maxPrevia; i++) {
            const registro = this.registrosValidos[i];
            const row = document.createElement('tr');
            row.className = 'hover:bg-gray-50';
            
            row.innerHTML = `
                <td class="px-3 py-2 text-gray-800">${this.escapeHtml(registro.nome)}</td>
                <td class="px-3 py-2 text-gray-600">${registro.genero}</td>
                <td class="px-3 py-2 text-gray-600">${registro.dataNascimento}</td>
                <td class="px-3 py-2">
                    <span class="px-2 py-1 text-xs rounded-full ${
                        registro.turma === 'A' ? 'bg-blue-100 text-blue-800' :
                        registro.turma === 'B' ? 'bg-green-100 text-green-800' :
                        'bg-purple-100 text-purple-800'
                    }">
                        ${registro.turma}
                    </span>
                </td>
            `;
            
            previewBody.appendChild(row);
        }

        if (this.registrosValidos.length > 5) {
            const moreRow = document.createElement('tr');
            moreRow.innerHTML = `
                <td colspan="4" class="px-3 py-2 text-center text-gray-500 italic">
                    ... e mais ${this.registrosValidos.length - 5} registros
                </td>
            `;
            previewBody.appendChild(moreRow);
        }
    }

    exibirErros() {
        const errorList = document.getElementById('errorList');
        errorList.innerHTML = '';

        this.erros.forEach(erro => {
            const li = document.createElement('li');
            li.textContent = erro;
            errorList.appendChild(li);
        });

        document.getElementById('errors').classList.remove('hidden');
    }

    limparResultados() {
        document.getElementById('statistics').classList.add('hidden');
        document.getElementById('preview').classList.add('hidden');
        document.getElementById('downloadBtn').classList.add('hidden');
        document.getElementById('errors').classList.add('hidden');
        
        this.registrosValidos = [];
        this.erros = [];
    }

    baixarExcel() {
        if (this.registrosValidos.length === 0) {
            this.mostrarAlerta('Nenhum registro válido para exportar', 'error');
            return;
        }

        try {
            // Preparar dados para o Excel
            const dados = [
                this.cabecalhos,
                ...this.registrosValidos.map(registro => [
                    registro.nome,
                    registro.genero,
                    registro.dataNascimento,
                    registro.turma
                ])
            ];

            // Criar worksheet
            const ws = XLSX.utils.aoa_to_sheet(dados);

            // Criar workbook
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Pessoas");

            // Gerar nome do arquivo
            const nomeArquivo = `pessoas_processadas_${new Date().toISOString().slice(0, 10)}.xlsx`;

            // Baixar arquivo
            XLSX.writeFile(wb, nomeArquivo);

            this.mostrarAlerta('Planilha Excel gerada com sucesso!', 'success');
        } catch (error) {
            this.mostrarAlerta('Erro ao gerar Excel: ' + error.message, 'error');
        }
    }

    mostrarAlerta(mensagem, tipo) {
        // Criar elemento de alerta
        const alerta = document.createElement('div');
        alerta.className = `fixed top-4 right-4 p-4 rounded-lg shadow-lg z-50 fade-in ${
            tipo === 'success' ? 'bg-green-500 text-white' :
            tipo === 'error' ? 'bg-red-500 text-white' :
            'bg-blue-500 text-white'
        }`;
        
        alerta.innerHTML = `
            <div class="flex items-center">
                <i class="fas ${
                    tipo === 'success' ? 'fa-check-circle' :
                    tipo === 'error' ? 'fa-exclamation-circle' :
                    'fa-info-circle'
                } mr-3"></i>
                <span>${mensagem}</span>
            </div>
        `;

        document.body.appendChild(alerta);

        // Remover após 3 segundos
        setTimeout(() => {
            alerta.remove();
        }, 3000);
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}

// Inicializar o sistema quando o DOM estiver carregado
document.addEventListener('DOMContentLoaded', () => {
    new ProcessadorPessoas();
});
