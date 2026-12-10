require("dotenv").config();

const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const app = express();

app.use(cors());
app.use(express.json({ limit: "10mb" }));

app.use(express.static(path.join(__dirname, "..")));

// ARQUIVOS E PASTAS

const produtosPath = path.join(__dirname, "../dados/produtos.json");
const pedidosPath = path.join(__dirname, "../dados/pedidos.json");
const uploadsDir = path.join(__dirname, "../imagens/produtos");

fs.mkdirSync(path.dirname(produtosPath), { recursive: true });
fs.mkdirSync(path.dirname(pedidosPath), { recursive: true });
fs.mkdirSync(uploadsDir, { recursive: true });

if (!fs.existsSync(produtosPath)) {
    fs.writeFileSync(produtosPath, "[]");
}

if (!fs.existsSync(pedidosPath)) {
    fs.writeFileSync(pedidosPath, "[]");
}

// FUNÇÕES DE ARQUIVOS

function lerProdutos() {
    return JSON.parse(fs.readFileSync(produtosPath, "utf8"));
}

function salvarProdutos(produtos) {
    fs.writeFileSync(produtosPath, JSON.stringify(produtos, null, 4));
}

function lerPedidos() {
    return JSON.parse(fs.readFileSync(pedidosPath, "utf8"));
}

function salvarPedidos(pedidos) {
    fs.writeFileSync(pedidosPath, JSON.stringify(pedidos, null, 4));
}

// AUTENTICAÇÃO DO ADMINISTRADOR

function gerarToken() {
    const payload = Buffer.from(JSON.stringify({
        expiracao: Date.now() + 12 * 60 * 60 * 1000
    })).toString("base64url");

    const assinatura = crypto
        .createHmac("sha256", process.env.ADMIN_PASSWORD)
        .update(payload)
        .digest("hex");

    return `${payload}.${assinatura}`;
}

function protegerAdmin(req, res, next) {
    const token = req.headers.authorization;

    if (!token || !token.startsWith("Bearer ")) {
        return res.status(401).json({
            erro: "Acesso não autorizado."
        });
    }

    try {
        if (!process.env.ADMIN_PASSWORD) {
            throw new Error("Senha administrativa não configurada.");
        }

        const partes = token.replace("Bearer ", "").split(".");

        if (partes.length !== 2) {
            throw new Error("Token inválido.");
        }

        const [payload, assinatura] = partes;

        const assinaturaCorreta = crypto
            .createHmac("sha256", process.env.ADMIN_PASSWORD)
            .update(payload)
            .digest("hex");

        const assinaturaBuffer = Buffer.from(assinatura);
        const corretaBuffer = Buffer.from(assinaturaCorreta);

        if (
            assinaturaBuffer.length !== corretaBuffer.length ||
            !crypto.timingSafeEqual(assinaturaBuffer, corretaBuffer)
        ) {
            throw new Error("Token inválido.");
        }

        const dados = JSON.parse(
            Buffer.from(payload, "base64url").toString("utf8")
        );

        if (Date.now() > dados.expiracao) {
            throw new Error("Token expirado.");
        }

        next();

    } catch (erro) {
        return res.status(401).json({
            erro: "Acesso não autorizado."
        });
    }
}

app.post("/admin/login", (req, res) => {
    const { usuario, senha } = req.body;

    if (!process.env.ADMIN_USER || !process.env.ADMIN_PASSWORD) {
        return res.status(500).json({
            erro: "Configure ADMIN_USER e ADMIN_PASSWORD no ambiente."
        });
    }

    if (
        usuario !== process.env.ADMIN_USER ||
        senha !== process.env.ADMIN_PASSWORD
    ) {
        return res.status(401).json({
            erro: "Usuário ou senha incorretos."
        });
    }

    const token = gerarToken();

    res.json({
        sucesso: true,
        token
    });
});

// ABRIR PAINEL

app.get("/admin", (req, res) => {
    res.sendFile(path.join(__dirname, "../admin.html"));
});

// LISTAR PRODUTOS NO PAINEL

app.get("/admin/produtos", protegerAdmin, (req, res) => {
    try {
        res.json(lerProdutos());
    } catch (erro) {
        res.status(500).json({ erro: erro.message });
    }
});

// CADASTRAR PRODUTO

app.post("/admin/produtos", protegerAdmin, (req, res) => {
    try {
        const produtos = lerProdutos();

        const {
            nome,
            descricao,
            preco,
            custo,
            categoria,
            estoque,
            tamanhos,
            imagem
        } = req.body;

        if (!nome || !preco || Number(preco) <= 0) {
            return res.status(400).json({
                erro: "Informe o nome e um preço válido."
            });
        }

        let caminhoImagem = "";

        if (imagem && imagem.startsWith("data:image/")) {
            const partes = imagem.match(
                /^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/
            );

            if (!partes) {
                return res.status(400).json({
                    erro: "Formato de imagem inválido."
                });
            }

            const extensao = partes[1] === "jpeg" ? "jpg" : partes[1];
            const nomeArquivo = `${Date.now()}.${extensao}`;

            fs.writeFileSync(
                path.join(uploadsDir, nomeArquivo),
                Buffer.from(partes[2], "base64")
            );

            caminhoImagem = `imagens/produtos/${nomeArquivo}`;
        }

        const novoProduto = {
            id: Date.now(),
            nome,
            descricao: descricao || "",
            preco: Number(preco),
            custo: Number(custo) || 0,
            categoria: categoria || "",
            estoque: Number(estoque) || 0,
            tamanhos: tamanhos || "",
            imagem: caminhoImagem
        };

        produtos.push(novoProduto);
        salvarProdutos(produtos);

        res.status(201).json(novoProduto);

    } catch (erro) {
        res.status(500).json({ erro: erro.message });
    }
});

// EDITAR PRODUTO

app.put("/admin/produtos/:id", protegerAdmin, (req, res) => {
    try {
        const produtos = lerProdutos();
        const id = Number(req.params.id);

        const produto = produtos.find(p => p.id === id);

        if (!produto) {
            return res.status(404).json({
                erro: "Produto não encontrado."
            });
        }

        const {
            nome,
            descricao,
            preco,
            custo,
            categoria,
            estoque,
            tamanhos,
            imagem
        } = req.body;

        let caminhoImagem = produto.imagem;

        if (imagem && imagem.startsWith("data:image/")) {
            const partes = imagem.match(
                /^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/
            );

            if (!partes) {
                return res.status(400).json({
                    erro: "Formato de imagem inválido."
                });
            }

            const extensao = partes[1] === "jpeg" ? "jpg" : partes[1];
            const nomeArquivo = `${Date.now()}.${extensao}`;

            fs.writeFileSync(
                path.join(uploadsDir, nomeArquivo),
                Buffer.from(partes[2], "base64")
            );

            caminhoImagem = `imagens/produtos/${nomeArquivo}`;
        }

        produto.nome = nome || produto.nome;
        produto.descricao = descricao || "";
        produto.preco = Number(preco);
        produto.custo = Number(custo) || 0;
        produto.categoria = categoria || "";
        produto.estoque = Number(estoque) || 0;
        produto.tamanhos = tamanhos || "";
        produto.imagem = caminhoImagem;

        salvarProdutos(produtos);

        res.json({
            mensagem: "Produto atualizado com sucesso!",
            produto
        });

    } catch (erro) {
        res.status(500).json({ erro: erro.message });
    }
});

// EXCLUIR PRODUTO

app.delete("/admin/produtos/:id", protegerAdmin, (req, res) => {
    try {
        const produtos = lerProdutos();
        const id = Number(req.params.id);

        const novosProdutos = produtos.filter(p => p.id !== id);

        if (novosProdutos.length === produtos.length) {
            return res.status(404).json({
                erro: "Produto não encontrado."
            });
        }

        salvarProdutos(novosProdutos);

        res.json({
            mensagem: "Produto excluído com sucesso!"
        });

    } catch (erro) {
        res.status(500).json({ erro: erro.message });
    }
});

// PRODUTOS DA VITRINE

app.get("/catalogo-produtos", (req, res) => {
    try {
        const produtos = lerProdutos();
        res.json(produtos);
    } catch (erro) {
        res.status(500).json({
            erro: "Não foi possível carregar os produtos."
        });
    }
});

// FRETE - SUPERFRETE

app.get("/frete", async (req, res) => {
    try {
        const resposta = await fetch(
            "https://api.superfrete.com/api/v0/calculator",
            {
                method: "POST",
                headers: {
                    "Authorization": "Bearer " + process.env.SUPERFRETE_TOKEN,
                    "User-Agent": "VS Imports - contato técnico",
                    "accept": "application/json",
                    "content-type": "application/json"
                },
                body: JSON.stringify({
                    from: {
                        postal_code: "13905-710"
                    },
                    to: {
                        postal_code: req.query.cep
                    },
                    package: {
                        weight: 0.3,
                        height: 5,
                        width: 25,
                        length: 35
                    },
                    services: "1,2",
                    options: {
                        own_hand: false,
                        receipt: false,
                        use_insurance_value: false
                    }
                })
            }
        );

        const dados = await resposta.json();
        res.status(resposta.status).json(dados);

    } catch (erro) {
        res.status(500).json({ erro: erro.message });
    }
});

// TESTAR ASAAS

app.get("/teste-asaas", async (req, res) => {
    try {
        const resposta = await fetch(
            "https://api.asaas.com/v3/customers?limit=1",
            {
                headers: {
                    "access_token": process.env.ASAAS_API_KEY,
                    "accept": "application/json"
                }
            }
        );

        const dados = await resposta.json();
        res.status(resposta.status).json(dados);

    } catch (erro) {
        res.status(500).json({ erro: erro.message });
    }
});

// CRIAR COBRANÇA

app.post("/criar-cobranca", async (req, res) => {
    try {
        const valor = Number(req.body.valor);

        if (!valor || valor <= 0) {
            return res.status(400).json({
                erro: "Valor inválido."
            });
        }

        const resposta = await fetch(
            "https://api.asaas.com/v3/paymentLinks",
            {
                method: "POST",
                headers: {
                    "access_token": process.env.ASAAS_API_KEY,
                    "accept": "application/json",
                    "content-type": "application/json"
                },
                body: JSON.stringify({
                    name: "Pedido VS Imports",
                    description: "Compra na VS Imports",
                    value: valor,
                    billingType: "PIX",
                    chargeType: "DETACHED",
                    dueDateLimitDays: 1
                })
            }
        );

        const dados = await resposta.json();
        res.status(resposta.status).json(dados);

    } catch (erro) {
        res.status(500).json({ erro: erro.message });
    }
});

// CADASTRAR PEDIDO

app.post("/pedidos", (req, res) => {
    try {
        const pedidos = lerPedidos();

        const novoPedido = req.body;

        novoPedido.id = pedidos.length
            ? Math.max(...pedidos.map(p => Number(p.id) || 0)) + 1
            : 1;

        pedidos.push(novoPedido);
        salvarPedidos(pedidos);

        res.json(novoPedido);

    } catch (erro) {
        res.status(500).json({ erro: erro.message });
    }
});

// LISTAR PEDIDOS

app.get("/pedidos", (req, res) => {
    try {
        res.json(lerPedidos());
    } catch (erro) {
        res.status(500).json({ erro: erro.message });
    }
});

// WEBHOOK ASAAS

app.post("/webhook/asaas", (req, res) => {
    try {
        const evento = req.body;

        console.log("Webhook recebido:");
        console.log(evento);

        if (evento.event !== "PAYMENT_RECEIVED") {
            return res.sendStatus(200);
        }

        const paymentId = evento.payment.id;
        const pedidos = lerPedidos();

        const pedido = pedidos.find(
            pedido => pedido.paymentId === paymentId
        );

        if (!pedido) {
            console.log("Pedido não encontrado.");
            return res.sendStatus(200);
        }

        pedido.status = "PAGO";

        salvarPedidos(pedidos);

        console.log("Pedido atualizado para PAGO.");

        res.sendStatus(200);

    } catch (erro) {
        console.error(erro);
        res.sendStatus(500);
    }
});

// INICIAR SERVIDOR

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Servidor rodando na porta ${PORT}`);
});