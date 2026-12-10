// Exibe na vitrine os produtos cadastrados pelo painel administrativo.
fetch('/catalogo-produtos').then(r=>r.json()).then(lista=>{
 const grade=document.querySelector('.produtos-grid'); if(!grade)return;
 lista.forEach(p=>{
  const card=document.createElement('div');card.className='produto';
  const imagem=document.createElement('div');imagem.className='produto-img';const img=document.createElement('img');img.src=p.imagem||'imagens/inicio2.png';img.alt=p.nome;imagem.appendChild(img);
  const info=document.createElement('div');info.className='produto-info';const nome=document.createElement('h3');nome.textContent=p.nome;const preco=document.createElement('p');preco.textContent='R$ '+Number(p.preco).toFixed(2).replace('.',',');info.append(nome,preco);
  if(p.descricao){const desc=document.createElement('p');desc.textContent=p.descricao;info.appendChild(desc);}
  const area=document.createElement('div');area.className='tamanho-produto';const label=document.createElement('span');label.textContent='TAMANHO / COR';const tamanhos=document.createElement('div');tamanhos.className='tamanhos';
  (p.tamanhos||'Único').split(',').map(x=>x.trim()).filter(Boolean).forEach(t=>{const b=document.createElement('button');b.type='button';b.className='tamanho';b.dataset.tamanho=t;b.textContent=t;b.onclick=()=>{tamanhos.querySelectorAll('button').forEach(x=>x.classList.remove('selecionado'));b.classList.add('selecionado');};tamanhos.appendChild(b);});area.append(label,tamanhos);info.appendChild(area);
  const btn=document.createElement('button');btn.className='adicionar-carrinho';btn.textContent='ADICIONAR AO CARRINHO';btn.dataset.nome=p.nome;btn.dataset.preco=p.preco;btn.onclick=()=>{const escolhido=tamanhos.querySelector('.selecionado');if(!escolhido){alert('Selecione um tamanho ou opção.');return;}if(Number(p.estoque)<=0){alert('Produto sem estoque no momento.');return;}localStorage.setItem('produtoCarrinho',JSON.stringify({nome:p.nome,preco:Number(p.preco),tamanho:escolhido.dataset.tamanho,imagem:img.src}));localStorage.setItem('quantidadeCarrinho','1');localStorage.removeItem('freteCarrinho');location.href='carrinho.html';};info.appendChild(btn);card.append(imagem,info);grade.appendChild(card);
 });
}).catch(e=>console.error('Não foi possível carregar os produtos do painel:',e));
