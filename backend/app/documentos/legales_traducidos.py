"""Los textos legales de Colombia en inglés y en portugués, para leerlos. El que vale es el español (`legales.py`).

Traducción de trabajo, sin revisar por una persona abogada: siempre se publica con ese estado. Van punto por punto en el
mismo orden que el español; si cambia un punto allá, cambia aquí y sube la versión.
"""

Puntos = list[tuple[str, str]]

AVISO = {
    "en": "This is a translation to help you read. The Spanish version is the one that applies.",
    "pt": "Esta é uma tradução para facilitar a leitura. A versão em espanhol é a que vale.",
}

TRADUCIDOS: dict[str, dict[str, tuple[str, Puntos, Puntos]]] = {
    "en": {
        "terminos": (
            "Terms and conditions",
            [
                ("Over 18s only", "And with your real details."),
                ("Every ticket is in your name", "It can't be resold or passed to someone else."),
                ("You only buy on Clover", "Anything you pay elsewhere doesn't take part."),
                ("The prize is delivered", "It's never exchanged for money."),
            ],
            [
                (
                    "Who we are",
                    "Clover S.A.S. provides a platform to publish raffles, buy tickets, follow the draw and receive the "
                    "prize. Each raffle is run by an organizer, who is responsible for it. Clover verifies their "
                    "identity and the prize before publishing it.",
                ),
                (
                    "Guarantee levels",
                    "“Verificada por Clover” (verified by Clover) means that we checked the organizer and the prize, "
                    "and that Clover backs the delivery. Those raffles don't have an operator's authorization yet, and "
                    "the raffle page and the ticket say so.\n“5 garantías” (5 guarantees) means that the raffle also has "
                    "an authorization number and its duties paid.",
                ),
                (
                    "Your account",
                    "You need to be over 18 and register with your real details. Your account is personal. Look after "
                    "your sign-in code: Clover never asks for it by phone or message.",
                ),
                (
                    "Buying tickets",
                    "You choose your numbers and have 10 minutes to pay. The payment is processed by a payment gateway; "
                    "Clover doesn't see your card or account details. You can buy up to 100 tickets per purchase. Some "
                    "raffles have a minimum purchase: you see it before choosing.",
                ),
                (
                    "Where you can buy",
                    "Each raffle says where it's sold: a municipality, a department or the whole country. We confirm "
                    "your location when you pay.",
                ),
                (
                    "Draws and results",
                    "The winner comes from a lottery's top prize or from a random number supplied by an external "
                    "service. The raffle page says which one. We publish the result with its proof, so anyone can check "
                    "it.",
                ),
                (
                    "Prizes and delivery",
                    "The organizer delivers the prize within 30 days of Clover verifying the winner, with a signed record. You have one year "
                    "from the draw to claim it. Prizes are subject to the occasional gains tax. Nobody may ask you for "
                    "money to deliver a prize.",
                ),
                (
                    "Refunds",
                    "If a raffle is cancelled, we refund everything you paid. We also do so if we charged you twice, or "
                    "if the payment went through and the ticket didn't. A paid ticket isn't cancelled because you "
                    "changed your mind, unless the law allows it.",
                ),
                (
                    "Messages, groups and videos",
                    "Treat other people well. We remove anything that offers payments elsewhere, deceives, offends or "
                    "shows another person's data. You can report any content.",
                ),
                (
                    "The Assistant",
                    "It answers questions with the help of artificial intelligence. It can be wrong: to buy, claim or "
                    "get paid, what counts is what the raffle page, the rules and your ticket say.",
                ),
                (
                    "Responsible gaming",
                    "Only play with what you can afford to spend. A raffle is for fun, not a way to make money.",
                ),
                (
                    "Claims",
                    "You open them in the app or on the website and we answer within 15 business days at most. You can "
                    "also go to the Superintendencia de Industria y Comercio (Colombia's consumer authority).",
                ),
                (
                    "Changes",
                    "If we change these terms we'll tell you beforehand. Raffles you've already bought keep their rules.",
                ),
            ],
        ),
        "terminos-rifadores": (
            "Terms for organizers",
            [
                ("Your identity, verified", "People over 18 and companies."),
                (
                    "New prizes, with an invoice",
                    "In your name. No money, used goods, weapons, alcohol or tobacco.",
                ),
                ("Up to 2 raffles a month", "And the draw, more than 30 days away."),
                ("The money comes at the end", "After you deliver the prize and Clover validates the record."),
            ],
            [
                (
                    "Who can organize raffles",
                    "People over 18 and companies whose identity has been verified by Clover. The bank account must be "
                    "in your name or your company's.",
                ),
                (
                    "What we check",
                    "Your identity, and the invoice, serial number and proof of ownership of each prize. Clover may ask "
                    "for more documents, return the raffle for corrections or not approve it.",
                ),
                (
                    "The prize",
                    "It's worth at least 30% of the total value of the tickets. It's new, it's in your name, and it "
                    "isn't sold or handed over before the draw.",
                ),
                (
                    "What you pay",
                    "Clover's commission is 8% of the total value of the tickets and is paid when you send the raffle "
                    "for review. The payment gateway charges 2.9% of sales. If you sell less, we refund the matching "
                    "part of the commission. If the raffle is authorized, you also pay the exploitation duties, 14%.",
                ),
                (
                    "Sales",
                    "Tickets are only sold on Clover, with your numbers and in the places you chose. Sales close on the "
                    "business day before the draw, at 23:00. You can't buy in your own raffle.",
                ),
                (
                    "Draw",
                    "Nobody intervenes: neither you nor Clover chooses the winner. The list of sold tickets is saved "
                    "beforehand and doesn't change.",
                ),
                (
                    "Delivery",
                    "You have 30 days from when Clover verifies the winner to deliver the prize, with a record, photos and signatures. Any expenses you "
                    "advertised as included are on you.",
                ),
                (
                    "When you get the money",
                    "After you deliver the prize and Clover validates the record. It goes to your verified account.",
                ),
                (
                    "Delivery backing",
                    "If you don't deliver, Clover answers to the winner and charges you what it paid, plus expenses.",
                ),
                (
                    "If you don't comply",
                    "We pause sales, refund the buyers and may close your account. If there's deception, we report it "
                    "to the authorities.",
                ),
                (
                    "Advertising and videos",
                    "Show the real prize. Don't promise winnings, don't ask for payments elsewhere and don't remove the "
                    "responsible gaming line.",
                ),
                (
                    "Buyers' data",
                    "You see their alias. The winner's name and ID are used only to deliver the prize.",
                ),
                (
                    "Changes",
                    "If we change these terms we'll tell you beforehand. Published raffles keep the rules they came out "
                    "with.",
                ),
            ],
        ),
        "politica-datos": (
            "Data processing policy",
            [
                ("We ask for what's needed", "For your account, your tickets and the prize delivery."),
                ("We don't sell your data", "Nor do we use it for anything else without your permission."),
                ("You decide", "You can see it, correct it or ask us to delete it."),
            ],
            [
                (
                    "Who is responsible for your data",
                    "Clover S.A.S., as data controller, under Colombia's Law 1581 of 2012.",
                ),
                (
                    "What data we use",
                    "Name, ID, date of birth, email, mobile and municipality. To verify your identity: photos of your "
                    "ID and your face. To sell and pay: purchases, payment references and the organizer's bank account. "
                    "From your use of the app: approximate location, device and activity.",
                ),
                (
                    "Sensitive data",
                    "The photo of your face is sensitive data. It's used to check that it's you and, if you "
                    "organize raffles, to know whether your face is already in another profile: an encrypted pattern is made "
                    "from it, and after 90 days we delete the photos and the pattern. You're not obliged to authorize it. "
                    "Without it you can't organize raffles or collect a prize.",
                ),
                (
                    "What we use it for",
                    "To create your account, issue tickets, hold draws, deliver prizes, prevent fraud, comply with the "
                    "law and, if you authorize it, send you news.",
                ),
                (
                    "Who we share it with",
                    "With the payment gateway, the providers that verify identity and send notifications, the organizer "
                    "delivering a prize to you, and the authorities that request it by law. Some providers store data "
                    "outside Colombia.",
                ),
                ("The public record", "It stores your ticket's fingerprint. Your name and ID don't appear there."),
                (
                    "Your rights",
                    "To know, update, correct and delete your data, ask for proof of your authorization and withdraw it. "
                    "You do it in “Account”, under “Your data”. We answer queries within 10 business days and claims "
                    "within 15.",
                ),
                (
                    "How long we keep it",
                    "While you have an account, plus the time the law requires for purchases, prizes and payments.",
                ),
                (
                    "How we protect it",
                    "It's encrypted. Only those who need it for their work can see it, and every access is recorded.",
                ),
                (
                    "Minors",
                    "Clover is only for people over 18. If we find an account that belongs to a minor, we close it.",
                ),
            ],
        ),
    },
    "pt": {
        "terminos": (
            "Termos e condições",
            [
                ("Só para maiores de 18", "E com seus dados reais."),
                ("Cada bilhete fica no seu nome", "Não se revende nem se passa para outra pessoa."),
                ("Só se compra no Clover", "O que você pagar por fora não participa."),
                ("O prêmio é entregue", "Nunca é trocado por dinheiro."),
            ],
            [
                (
                    "Quem somos",
                    "A Clover S.A.S. oferece uma plataforma para publicar rifas, comprar bilhetes, acompanhar o sorteio "
                    "e receber o prêmio. Cada rifa é feita por um organizador, que responde por ela. O Clover verifica a "
                    "identidade dele e o prêmio antes de publicá-la.",
                ),
                (
                    "Níveis de garantia",
                    "“Verificada por Clover” quer dizer que conferimos quem faz a rifa e o prêmio, e que o Clover "
                    "respalda a entrega. Essas rifas ainda não têm autorização de operador, e a página da rifa e o "
                    "bilhete dizem isso.\n“5 garantías” (5 garantias) quer dizer que, além disso, a rifa tem número de "
                    "autorização e direitos pagos.",
                ),
                (
                    "Sua conta",
                    "Você precisa ter mais de 18 anos e se cadastrar com seus dados reais. Sua conta é pessoal. Cuide do "
                    "seu código de acesso: o Clover nunca pede esse código por telefone nem por mensagem.",
                ),
                (
                    "Compra de bilhetes",
                    "Você escolhe os números e tem 10 minutos para pagar. O pagamento é processado por uma plataforma de "
                    "pagamentos; o Clover não vê os dados do seu cartão nem da sua conta. Você pode comprar até 100 "
                    "bilhetes por compra. Algumas rifas têm compra mínima: você vê isso antes de escolher.",
                ),
                (
                    "Onde você pode comprar",
                    "Cada rifa diz onde é vendida: um município, um departamento ou todo o país. Confirmamos sua "
                    "localização na hora de pagar.",
                ),
                (
                    "Sorteios e resultados",
                    "O ganhador sai do prêmio principal de uma loteria ou de um número aleatório que vem de um serviço "
                    "externo. A página da rifa diz qual. Publicamos o resultado com sua prova, para que qualquer pessoa "
                    "possa conferir.",
                ),
                (
                    "Prêmios e entregas",
                    "O organizador entrega o prêmio em no máximo 30 dias depois que a Clover verifica quem ganhou, com ata e assinaturas. Você tem um ano desde o "
                    "sorteio para resgatá-lo. Os prêmios pagam o imposto de ganho ocasional. Ninguém pode pedir dinheiro "
                    "para entregar um prêmio a você.",
                ),
                (
                    "Devoluções",
                    "Se uma rifa for cancelada, devolvemos tudo o que você pagou. Também se cobrarmos duas vezes ou se o "
                    "pagamento foi feito e o bilhete não. Um bilhete pago não é anulado por mudança de opinião, salvo se "
                    "a lei permitir.",
                ),
                (
                    "Mensagens, grupos e vídeos",
                    "Trate bem as outras pessoas. Tiramos o que oferecer pagamentos por fora, enganar, ofender ou mostrar "
                    "dados de outra pessoa. Você pode denunciar qualquer conteúdo.",
                ),
                (
                    "O Assistente",
                    "Responde perguntas com a ajuda de inteligência artificial. Pode se enganar: para comprar, resgatar "
                    "ou receber, vale o que dizem a página da rifa, o regulamento e o seu bilhete.",
                ),
                (
                    "Jogo responsável",
                    "Jogue só com o que você pode gastar. Rifa é diversão, não uma forma de ganhar dinheiro.",
                ),
                (
                    "Reclamações",
                    "Você abre no app ou no site e respondemos em no máximo 15 dias úteis. Você também pode procurar a "
                    "Superintendencia de Industria y Comercio (autoridade do consumidor da Colômbia).",
                ),
                (
                    "Mudanças",
                    "Se mudarmos estes termos, avisaremos antes. As rifas em que você já comprou mantêm suas regras.",
                ),
            ],
        ),
        "terminos-rifadores": (
            "Termos para organizadores",
            [
                ("Sua identidade, verificada", "Pessoas maiores de 18 anos e empresas."),
                (
                    "Prêmios novos e com nota fiscal",
                    "No seu nome. Nada de dinheiro, bens usados, armas, álcool nem tabaco.",
                ),
                ("Até 2 rifas por mês", "E o sorteio, daqui a mais de 30 dias."),
                ("O dinheiro chega no final", "Depois de entregar o prêmio e de o Clover validar a ata."),
            ],
            [
                (
                    "Quem pode fazer rifas",
                    "Pessoas maiores de 18 anos e empresas com identidade verificada pelo Clover. A conta bancária deve "
                    "estar no seu nome ou no da sua empresa.",
                ),
                (
                    "O que conferimos",
                    "Sua identidade, a nota fiscal, o número de série e a prova de propriedade de cada prêmio. O Clover "
                    "pode pedir mais documentos, devolver a rifa para correção ou não aprová-la.",
                ),
                (
                    "O prêmio",
                    "Vale no mínimo 30% do total de bilhetes. É novo, está no seu nome e não é vendido nem entregue "
                    "antes do sorteio.",
                ),
                (
                    "O que você paga",
                    "A comissão do Clover é de 8% do total de bilhetes e é paga ao enviar a rifa para revisão. A "
                    "plataforma de pagamentos cobra 2,9% do que for vendido. Se você vender menos, devolvemos a parte "
                    "correspondente da comissão. Se a rifa tiver autorização, você também paga os direitos de exploração, de "
                    "14%.",
                ),
                (
                    "Vendas",
                    "Só se vende no Clover, com seus números e nos lugares que você escolheu. As vendas fecham no dia "
                    "útil anterior ao sorteio, às 23:00. Você não pode comprar na sua própria rifa.",
                ),
                (
                    "Sorteio",
                    "Ninguém interfere: nem você nem o Clover escolhem o ganhador. A lista de vendidos é guardada antes "
                    "e não muda.",
                ),
                (
                    "Entrega",
                    "Você tem 30 dias para entregar o prêmio depois que a Clover verifica quem ganhou, com ata, fotos e assinaturas. Os gastos que você anunciou "
                    "como incluídos ficam por sua conta.",
                ),
                (
                    "Quando você recebe o dinheiro",
                    "Depois de entregar o prêmio e de o Clover validar a ata. Vai para a sua conta verificada.",
                ),
                (
                    "Respaldo de entrega",
                    "Se você não entregar, o Clover responde a quem ganhou e cobra de você o que pagou, mais os gastos.",
                ),
                (
                    "Se você não cumprir",
                    "Pausamos as vendas, devolvemos o dinheiro a quem comprou e podemos encerrar sua conta. Se houver "
                    "engano proposital, informamos as autoridades.",
                ),
                (
                    "Publicidade e vídeos",
                    "Mostre o prêmio real. Não prometa ganhos, não peça pagamentos por fora e não tire a linha de jogo "
                    "responsável.",
                ),
                (
                    "Dados de quem compra",
                    "Você vê o apelido. O nome e o documento de quem ganha são usados só para entregar o prêmio.",
                ),
                (
                    "Mudanças",
                    "Se mudarmos estes termos, avisaremos antes. As rifas publicadas mantêm as regras com que saíram.",
                ),
            ],
        ),
        "politica-datos": (
            "Política de tratamento de dados",
            [
                ("Pedimos o necessário", "Para sua conta, seus bilhetes e a entrega do prêmio."),
                ("Não vendemos seus dados", "Nem usamos para outra coisa sem a sua permissão."),
                ("Você decide", "Pode ver, corrigir ou pedir que a gente apague."),
            ],
            [
                (
                    "Quem responde pelos seus dados",
                    "A Clover S.A.S., como responsável pelo tratamento, segundo a Lei 1581 de 2012 da Colômbia.",
                ),
                (
                    "Que dados usamos",
                    "Nome, documento, data de nascimento, e-mail, celular e município. Para verificar sua identidade: "
                    "fotos do documento e do rosto. Para vender e pagar: compras, referências de pagamento e conta "
                    "bancária de quem faz a rifa. Do uso do app: localização aproximada, aparelho e atividade.",
                ),
                (
                    "Dados sensíveis",
                    "A foto do seu rosto é um dado sensível. É usada para comprovar que é você e, se você faz "
                    "rifas, para saber se o seu rosto já está em outro perfil: dela sai um padrão criptografado, e após 90 dias "
                    "apagamos as fotos e o padrão. Você não tem obrigação de autorizá-la. Sem ela, você não pode fazer rifas "
                    "nem receber um prêmio.",
                ),
                (
                    "Para que usamos",
                    "Criar sua conta, emitir bilhetes, fazer sorteios, entregar prêmios, prevenir fraudes, cumprir a lei "
                    "e, se você autorizar, enviar novidades.",
                ),
                (
                    "Com quem compartilhamos",
                    "Com a plataforma de pagamentos, os fornecedores que verificam a identidade e enviam avisos, o "
                    "organizador que entrega um prêmio a você e as autoridades que pedirem por lei. Alguns fornecedores "
                    "guardam dados fora da Colômbia.",
                ),
                (
                    "O registro público",
                    "Guarda a impressão digital do seu bilhete. Seu nome e seu documento não aparecem ali.",
                ),
                (
                    "Seus direitos",
                    "Conhecer, atualizar, corrigir e apagar seus dados, pedir prova da sua autorização e retirá-la. Você "
                    "faz isso em “Conta”, em “Seus dados”. Respondemos consultas em 10 dias úteis e reclamações em 15.",
                ),
                (
                    "Por quanto tempo guardamos",
                    "Enquanto você tiver conta e pelo tempo que a lei exige para compras, prêmios e pagamentos.",
                ),
                (
                    "Como cuidamos deles",
                    "São criptografados. Só vê quem precisa deles para trabalhar, e cada consulta fica registrada.",
                ),
                (
                    "Menores de idade",
                    "O Clover é só para maiores de 18 anos. Se virmos uma conta de alguém menor, nós a encerramos.",
                ),
            ],
        ),
    },
}
