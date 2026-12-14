export function EmBreve({ titulo, marco, texto }: { titulo: string; marco: string; texto: string }) {
  return (
    <section class="tela">
      <h1>{titulo}</h1>
      <div class="cartao vazio">
        <p>{texto}</p>
        <p class="dica">Chega no marco {marco}.</p>
      </div>
    </section>
  );
}
