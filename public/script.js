class ProcessadorPessoas {
    constructor() {
        this.API_URL = window.location.origin;
        this.arquivoSelecionado = null;
        this.dadosProcessados = null;
        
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

        // Click on drop zone
        dropZone.addEventListener('click', (e) => {
            if (e.target.tagName !== 'INPUT') {
                fileInput.click();
            }
        });
    }

    selecionarArquivo(arquivo) {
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
        this.dadosProcessados = null;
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
            const formData = new FormData();
            formData.append('arquivo', this.arquivoSelecionado);

            this.atualizarProgresso(30);

            const response = await fetch(`${this.API_URL}/api/processar`, {
                method: 'POST',
                body: formData
            });

            this.atualizarProgresso(70);

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || 'Erro ao processar arquivo');
            }

            const resultado = await response.json();
            this.dadosProcessados = resultado;
            
            this.atualizarProgresso(100);
            this.exibirResultados();
            this.mostrarAlerta('Arquivo processado com sucesso!', 'success');

        } catch (error) {
            this.mostrarAlerta('Erro: ' + error.message, 'error');
        } finally {
            setTimeout(() => this.exibirProgresso(false), 500);
        }
    }

    async baixarExcel() {
        if (!this.arquivoSelecionado) {
            this.mostrarAlerta('Nenhum arquivo selecionado', 'error');
            return;
        }

        try {
            const formData = new FormData();
            formData.append('arquivo', this.arquivoSelecionado);

            const response = await fetch(`${this.API_URL}/api/download-excel`, {
                method: 'POST',
                body: formData
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || 'Erro ao gerar Excel');
            }

            // Criar blob e fazer download
            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `pessoas_processadas_${new Date().toISOString().slice(0, 10)}.xlsx`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);

            this.mostrarAlerta('Planilha Excel baixada com sucesso!', 'success');
        } catch (error) {
            this.mostrarAlerta('Erro ao baixar Excel: ' + error.message, 'error');
        }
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
        if (!this.dadosProcessados) return;

        const { registros, erros, totalValidos, totalErros } = this.dadosProcessados;

        // Estatísticas
        document.getElementById('validCount').textContent = totalValidos;
        document.getElementById('errorCount').textContent = totalErros;
        document.getElementById('statistics').classList.remove('hidden');

        // Prévia dos dados
        if (registros && registros.length > 0) {
            this.exibirPrevia(registros);
            document.getElementById('preview').classList.remove('hidden');
            document.getElementById('downloadBtn').classList.remove('hidden');
        }

        // Erros
        if (erros && erros.length > 0) {
            this.exibirErros(erros);
        }
    }

    exibirPrevia(registros) {
        const previewBody = document.getElementById('previewBody');
        previewBody.innerHTML = '';

        const maxPrevia = Math.min(5, registros.length);
        
        for (let i = 0; i < maxPrevia; i++) {
            const registro = registros[i];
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

        if (registros.length > 5) {
            const moreRow = document.createElement('tr');
            moreRow.innerHTML = `
                <td colspan="4" class="px-3 py-2 text-center text-gray-500 italic">
                    ... e mais ${registros.length - 5} registros
                </td>
            `;
            previewBody.appendChild(moreRow);
        }
    }

    exibirErros(erros) {
        const errorList = document.getElementById('errorList');
        errorList.innerHTML = '';

        erros.forEach(erro => {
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
        this.dadosProcessados = null;
    }

    mostrarAlerta(mensagem, tipo) {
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

// Inicializar
document.addEventListener('DOMContentLoaded', () => {
    new ProcessadorPessoas();
});
