"""Mensajes de error que ve el público, en inglés y en portugués.

La clave es el mensaje en español tal como está en el código, con `{}` donde lleva datos del caso. En la traducción esos
datos se nombran por su orden: `{0}`, `{1}`… Si un mensaje no está aquí, sale en español.

Si cambias un mensaje en el código, cambia aquí su clave: `tests/test_idiomas_y_paises.py` avisa de las que sobran.
"""

ERRORES: dict[str, tuple[str, str]] = {
    # ---- «Avisarme cuando esté» el sorteo con número al azar --------------------------------------------------------
    "El sorteo con número al azar ya está disponible.": (
        "The draw with a random number is already available.",
        "O sorteio com número aleatório já está disponível.",
    ),
    # ---- Pagar con la llave de Clover --------------------------------------------------------------------------
    "Ahora hay muchas personas pagando este valor con llave. Espera unos minutos o elige otra forma de pagar.": (
        "Many people are paying this amount with a key right now. Wait a few minutes or choose another way to pay.",
        "Muitas pessoas estão pagando este valor com chave agora. Espere um pouco ou escolha outra forma de pagar.",
    ),
    "Ahora no se puede pagar con llave Bre-B. Elige otra forma de pagar.": (
        "You can't pay with a Bre-B key right now. Choose another way to pay.",
        "Agora não dá para pagar com chave Bre-B. Escolha outra forma de pagar.",
    ),
    "Ya tienes varias transferencias esperando. Termina una o elige otra forma de pagar.": (
        "You already have several transfers waiting. Finish one or choose another way to pay.",
        "Você já tem várias transferências esperando. Termine uma ou escolha outra forma de pagar.",
    ),
    "Ya no alcanza el tiempo para transferir. Elige otra forma de pagar.": (
        "There isn't enough time left to transfer. Choose another way to pay.",
        "Não dá mais tempo de transferir. Escolha outra forma de pagar.",
    ),
    "Ese pago ya se cerró. Si transferiste, te devolvemos tu plata.": (
        "That payment is already closed. If you made the transfer, we'll return your money.",
        "Esse pagamento já foi encerrado. Se você transferiu, devolvemos o seu dinheiro.",
    ),
    "Nos dijiste que ya transferiste y estamos buscando tu plata. Espera un momento antes de pagar otra vez.": (
        "You told us you already made the transfer and we're looking for your money. Wait before paying again.",
        "Você disse que já transferiu e estamos procurando o seu dinheiro. Espere um momento antes de pagar de novo.",
    ),
    "Tu transferencia llegó y la estamos revisando. Espera la respuesta.": (
        "Your transfer arrived and we're reviewing it. Wait for the answer.",
        "Sua transferência chegou e estamos conferindo. Espere a resposta.",
    ),
    "Esa llave no parece completa. Escribe tu celular, tu correo, tu documento o tu llave con @.": (
        "That key doesn't look complete. Enter your phone number, your email, your ID number or your key with @.",
        "Essa chave não parece completa. Digite seu celular, seu e-mail, seu documento ou sua chave com @.",
    ),
    "Este pago no tiene nada por devolver.": (
        "This payment has nothing to return.",
        "Este pagamento não tem nada a devolver.",
    ),
    "Escribe a qué llave tuya te devolvemos la plata.": (
        "Enter which of your keys we should return the money to.",
        "Digite para qual chave sua devolvemos o dinheiro.",
    ),
    # ---- Pagar en las pantallas de Clover -------------------------------------------------------------------------
    "Revisa los datos de tu tarjeta.": ("Check your card details.", "Confira os dados do seu cartão."),
    "Escribe el celular de tu Nequi.": ("Enter your Nequi phone number.", "Digite o celular do seu Nequi."),
    "Elige tu banco.": ("Choose your bank.", "Escolha seu banco."),
    "Ese medio se paga en la página de la pasarela.": (
        "That method is paid on the gateway's page.",
        "Esse meio é pago na página da plataforma.",
    ),
    "Ese pago ya no espera un código.": (
        "That payment is no longer waiting for a code.",
        "Esse pagamento já não espera um código.",
    ),
    "Ese código ya no sirve. Pide otro.": (
        "That code no longer works. Ask for another one.",
        "Esse código não serve mais. Peça outro.",
    ),
    "Ese no es. Míralo otra vez en el mensaje.": (
        "That's not it. Check the message again.",
        "Não é esse. Confira a mensagem de novo.",
    ),
    "Ese no es. Te queda 1 intento.": (
        "That's not it. You have 1 try left.",
        "Não é esse. Você tem mais 1 tentativa.",
    ),
    "Ese no es. Te quedan {} intentos.": (
        "That's not it. You have {0} tries left.",
        "Não é esse. Você tem mais {0} tentativas.",
    ),
    "Ya no podemos enviarte más códigos para este pago. Cierra y elige otra vez cómo pagar.": (
        "We can't send you more codes for this payment. Close and choose how to pay again.",
        "Não podemos enviar mais códigos para este pagamento. Feche e escolha de novo como pagar.",
    ),
    "La pasarela no responde. Intenta de nuevo en un momento.": (
        "The payment gateway isn't responding. Try again in a moment.",
        "A plataforma de pagamento não responde. Tente de novo em instantes.",
    ),
    "Este medio de pago cambió. Vuelve a intentarlo.": (
        "This payment method changed. Try again.",
        "Este meio de pagamento mudou. Tente de novo.",
    ),
    # ---- En vivo ------------------------------------------------------------------------------------------------
    "Para salir en vivo primero verifica tu identidad.": (
        "To go live, verify your identity first.",
        "Para entrar ao vivo, primeiro verifique sua identidade.",
    ),
    "Puedes salir en vivo mientras tu rifa está en venta.": (
        "You can go live while your raffle is on sale.",
        "Você pode entrar ao vivo enquanto sua rifa está à venda.",
    ),
    "Tu cuenta está suspendida. Por ahora no puedes salir en vivo.": (
        "Your account is suspended. You can't go live for now.",
        "Sua conta está suspensa. Por enquanto você não pode entrar ao vivo.",
    ),
    "Clover cerró tu último en vivo. Escríbenos por soporte para que otra persona lo revise.": (
        "Clover ended your last live. Write to support so someone else can review it.",
        "A Clover encerrou sua última transmissão ao vivo. Escreva para o suporte para que outra pessoa a revise.",
    ),
    "Ya estás en vivo con otra rifa. Termina ese primero.": (
        "You're already live with another raffle. End that one first.",
        "Você já está ao vivo com outra rifa. Encerre essa primeiro.",
    ),
    "Ese en vivo ya no está abierto.": (
        "That live is no longer open.",
        "Essa transmissão ao vivo já não está aberta.",
    ),
    "Hay mucha gente comentando. Inténtalo en unos segundos.": (
        "A lot of people are commenting. Try again in a few seconds.",
        "Há muita gente comentando. Tente em alguns segundos.",
    ),
    "El en vivo ya terminó.": (
        "The live has ended.",
        "A transmissão ao vivo já terminou.",
    ),
    "El servicio de video no respondió. Inténtalo de nuevo.": (
        "The video service didn't respond. Try again.",
        "O serviço de vídeo não respondeu. Tente de novo.",
    ),
    "Elige una hora con al menos 15 minutos de anticipación.": (
        "Choose a time at least 15 minutes from now.",
        "Escolha um horário com pelo menos 15 minutos de antecedência.",
    ),
    "Elige un día de los próximos 30 días.": (
        "Choose a day within the next 30 days.",
        "Escolha um dia dos próximos 30 dias.",
    ),
    "A esa hora ya habrán cerrado las ventas de tu rifa.": (
        "Your raffle's sales will have closed by then.",
        "Nesse horário as vendas da sua rifa já terão fechado.",
    ),
    "Ya estás saliendo en vivo con esta rifa.": (
        "You're already going live with this raffle.",
        "Você já está entrando ao vivo com esta rifa.",
    ),
    "Ya estás saliendo en vivo. Espera unos segundos.": (
        "You're already going live. Wait a few seconds.",
        "Você já está entrando ao vivo. Espere alguns segundos.",
    ),
    "Esta rifa no tiene en vivo.": (
        "This raffle has no live.",
        "Esta rifa não tem transmissão ao vivo.",
    ),
    "Esta rifa no tiene grabación.": (
        "This raffle has no recording.",
        "Esta rifa não tem gravação.",
    ),
    "Escribe un comentario.": (
        "Write a comment.",
        "Escreva um comentário.",
    ),
    "Escribe máximo 200 caracteres.": (
        "Write up to 200 characters.",
        "Escreva no máximo 200 caracteres.",
    ),
    "Quita el teléfono, la cuenta o el enlace. En el en vivo no se comparten datos de contacto ni de pago.": (
        "Remove the phone number, account or link. Contact and payment details can't be shared in a live.",
        "Retire o telefone, a conta ou o link. Ao vivo não se compartilham dados de contato nem de pagamento.",
    ),
    "No puedes comentar en este en vivo. Puedes seguir viéndolo.": (
        "You can't comment on this live. You can keep watching.",
        "Você não pode comentar nesta transmissão. Pode continuar assistindo.",
    ),
    "Ese comentario ya no está.": (
        "That comment is no longer there.",
        "Esse comentário já não está aqui.",
    ),
    "Ese comentario es tuyo o de Clover.": (
        "That comment is yours or Clover's.",
        "Esse comentário é seu ou da Clover.",
    ),
    "Ese en vivo ya no está programado.": (
        "That live is no longer scheduled.",
        "Essa transmissão ao vivo já não está programada.",
    ),
    "Este en vivo es tuyo.": (
        "This live is yours.",
        "Esta transmissão ao vivo é sua.",
    ),
    # ---- Generales ----------------------------------------------------------------------------------------------
    "No encontramos lo que buscas.": (
        "We couldn't find what you're looking for.",
        "Não encontramos o que você procura.",
    ),
    "Ingresa de nuevo para seguir.": ("Sign in again to continue.", "Entre novamente para continuar."),
    "No tienes permiso para hacer esto.": (
        "You don't have permission to do this.",
        "Você não tem permissão para fazer isso.",
    ),
    "Esta acción no está disponible por este medio.": (
        "This action isn't available here.",
        "Esta ação não está disponível por aqui.",
    ),
    "Hiciste muchas consultas seguidas. Espera 1 minuto y vuelve a intentarlo.": (
        "Too many requests in a row. Wait 1 minute and try again.",
        "Muitas consultas seguidas. Espere 1 minuto e tente de novo.",
    ),
    "Revisa los datos: hay campos que faltan o no son válidos.": (
        "Check your details: some fields are missing or not valid.",
        "Confira os dados: há campos que faltam ou não são válidos.",
    ),
    "No pudimos atender la solicitud.": (
        "We couldn't process your request.",
        "Não conseguimos atender à solicitação.",
    ),
    "Algo salió mal de nuestro lado. Inténtalo de nuevo en un momento.": (
        "Something went wrong on our side. Try again in a moment.",
        "Algo deu errado do nosso lado. Tente de novo em instantes.",
    ),
    "Hay mucha gente al mismo tiempo. Espera un momento e inténtalo de nuevo.": (
        "There are a lot of people at once. Wait a moment and try again.",
        "Há muita gente ao mesmo tempo. Espere um momento e tente de novo.",
    ),
    "El cuerpo de la petición pasa de {} KB.": (
        "The request is larger than {0} KB.",
        "A solicitação passa de {0} KB.",
    ),
    # ---- Ingreso y códigos --------------------------------------------------------------------------------------
    "Elige correo o celular.": ("Choose email or mobile.", "Escolha e-mail ou celular."),
    "Escribe un correo válido, por ejemplo nombre@correo.com.": (
        "Enter a valid email, for example name@email.com.",
        "Digite um e-mail válido, por exemplo nome@email.com.",
    ),
    "Escribe un celular de 10 cifras que empiece por 3.": (
        "Enter a 10-digit mobile number that starts with 3.",
        "Digite um celular de 10 dígitos que comece com 3.",
    ),
    "Por ahora el ingreso es solo con correo.": (
        "For now you can only sign in with email.",
        "Por enquanto, só é possível entrar com e-mail.",
    ),
    "Ese correo nos devuelve los mensajes. Revísalo o usa otro.": (
        "Messages to that email are bouncing. Check it or use another one.",
        "As mensagens para esse e-mail estão voltando. Confira ou use outro.",
    ),
    "Todavía no podemos enviar correos. Inténtalo más tarde.": (
        "We can't send emails yet. Try again later.",
        "Ainda não conseguimos enviar e-mails. Tente mais tarde.",
    ),
    "Todavía no podemos enviar códigos. Inténtalo más tarde.": (
        "We can't send codes yet. Try again later.",
        "Ainda não conseguimos enviar códigos. Tente mais tarde.",
    ),
    "No pudimos enviarte el código. Inténtalo de nuevo en un momento.": (
        "We couldn't send your code. Try again in a moment.",
        "Não conseguimos enviar o código. Tente de novo em instantes.",
    ),
    "No pudimos enviar el mensaje a ese celular. Revisa el número o usa tu correo.": (
        "We couldn't send the message to that phone. Check the number or use your email.",
        "Não conseguimos enviar a mensagem para esse celular. Confira o número ou use seu e-mail.",
    ),
    "Pide un código nuevo para seguir.": ("Request a new code to continue.", "Peça um novo código para continuar."),
    "Este código venció. Pide uno nuevo.": (
        "This code has expired. Request a new one.",
        "Este código venceu. Peça um novo.",
    ),
    "El código no es correcto. Te quedan {} intentos.": (
        "That code isn't right. You have {0} attempts left.",
        "O código não está certo. Restam {0} tentativas.",
    ),
    "El código no es correcto. Te queda 1 intento.": (
        "That code isn't right. You have 1 attempt left.",
        "O código não está certo. Resta 1 tentativa.",
    ),
    "Puedes pedir otro código en {} segundos.": (
        "You can request another code in {0} seconds.",
        "Você pode pedir outro código em {0} segundos.",
    ),
    "Hiciste demasiados intentos. Espera {} minutos.": (
        "Too many attempts. Wait {0} minutes.",
        "Muitas tentativas. Espere {0} minutos.",
    ),
    "Hiciste demasiados intentos. Espera un minuto o usa tu correo.": (
        "Too many attempts. Wait a minute or use your email.",
        "Muitas tentativas. Espere um minuto ou use seu e-mail.",
    ),
    "Hoy ya te enviamos muchos códigos. Usa el último que te llegó o inténtalo mañana.": (
        "We already sent you many codes today. Use the last one you received or try again tomorrow.",
        "Já enviamos muitos códigos hoje. Use o último que chegou ou tente amanhã.",
    ),
    "Hiciste demasiados intentos. Espera {} minutos o usa tu correo.": (
        "Too many attempts. Wait {0} minutes or use your email.",
        "Muitas tentativas. Espere {0} minutos ou use seu e-mail.",
    ),
    "Cambiaste tu contacto hace poco. Por seguridad, podrás hacer esto desde el {}.": (
        "You changed your contact details recently. For security, you can do this from {0}.",
        "Você mudou seu contato há pouco tempo. Por segurança, poderá fazer isso a partir de {0}.",
    ),
    "Confirma tu correo o tu celular para recibir el código.": (
        "Confirm your email or mobile to receive the code.",
        "Confirme seu e-mail ou celular para receber o código.",
    ),
    "Por ahí no podemos enviarte este código. Usa el otro medio.": (
        "We can't send you this code that way. Use the other option.",
        "Não podemos enviar este código por aí. Use o outro meio.",
    ),
    "Ya te enviamos varios códigos. Usa el último que te llegó o espera 30 minutos.": (
        "We already sent you several codes. Use the last one you received or wait 30 minutes.",
        "Já enviamos vários códigos. Use o último que chegou ou espere 30 minutos.",
    ),
    "Pediste muchos códigos hoy. Inténtalo mañana.": (
        "You've requested too many codes today. Try again tomorrow.",
        "Você pediu muitos códigos hoje. Tente amanhã.",
    ),
    "Cambiaste los datos después de pedir el código. Pide uno nuevo.": (
        "You changed the details after requesting the code. Request a new one.",
        "Você mudou os dados depois de pedir o código. Peça um novo.",
    ),
    "Cerramos tu sesión porque no hubo actividad. Ingresa de nuevo para seguir.": (
        "We closed your session because there was no activity. Sign in again to continue.",
        "Encerramos sua sessão por falta de atividade. Entre novamente para continuar.",
    ),
    "Abriste Clover en otro dispositivo y cerramos esta sesión. Ingresa de nuevo para seguir aquí.": (
        "You opened Clover on another device, so we closed this session. Sign in again to continue here.",
        "Você abriu o Clover em outro aparelho e encerramos esta sessão. Entre novamente para continuar aqui.",
    ),
    "Tu cuenta está bloqueada mientras revisamos un caso. Si es un error, comunícate con soporte de Clover.": (
        "Your account is locked while we review a case. If this is a mistake, contact Clover support.",
        "Sua conta está bloqueada enquanto analisamos um caso. Se for um erro, fale com o suporte do Clover.",
    ),
    "Tu cuenta de Clover está cerrada por una expulsión. Tus boletos vigentes siguen siendo válidos para el sorteo. "
    "Si crees que es un error, escríbenos a soporte.": (
        "Your Clover account was closed after an expulsion. Your current tickets are still valid for the draw. If you "
        "think this is a mistake, write to support.",
        "Sua conta do Clover foi encerrada por uma expulsão. Seus bilhetes vigentes continuam valendo para o sorteio. "
        "Se acha que é um erro, escreva para o suporte.",
    ),
    "Tu cuenta está suspendida hasta el {}. Mientras tanto no puedes comprar boletos, crear ni publicar rifas, "
    "escribir ni publicar. Conservas tus boletos, ves tus sorteos y puedes reclamar premios.": (
        "Your account is suspended until {0}. Until then you can't buy tickets, create or publish raffles, write or "
        "post. You keep your tickets, can see your draws and can claim prizes.",
        "Sua conta está suspensa até {0}. Até lá você não pode comprar bilhetes, criar nem publicar rifas, escrever "
        "nem publicar. Você mantém seus bilhetes, vê seus sorteios e pode resgatar prêmios.",
    ),
    "Tu cuenta está suspendida mientras revisamos un caso. Por ahora no puedes comprar boletos, crear ni publicar "
    "rifas, escribir ni publicar. Conservas tus boletos, ves tus sorteos y puedes reclamar premios.": (
        "Your account is suspended while we review a case. For now you can't buy tickets, create or publish raffles, "
        "write or post. You keep your tickets, can see your draws and can claim prizes.",
        "Sua conta está suspensa enquanto analisamos um caso. Por enquanto você não pode comprar bilhetes, criar nem "
        "publicar rifas, escrever nem publicar. Você mantém seus bilhetes, vê seus sorteios e pode resgatar prêmios.",
    ),
    "Tu cuenta está suspendida. Escríbenos a soporte.": (
        "Your account is suspended. Write to support.",
        "Sua conta está suspensa. Escreva para o suporte.",
    ),
    # ---- Tus datos y tu cuenta ----------------------------------------------------------------------------------
    "Para comprar debes ser mayor de 18 años.": (
        "You must be over 18 to buy.",
        "Para comprar, você precisa ter mais de 18 anos.",
    ),
    "Necesitamos tu autorización para crear la cuenta.": (
        "We need your authorization to create the account.",
        "Precisamos da sua autorização para criar a conta.",
    ),
    "Escribe solo números, sin puntos ni espacios.": (
        "Enter numbers only, with no dots or spaces.",
        "Digite só números, sem pontos nem espaços.",
    ),
    "Este documento ya tiene una cuenta. Ingresa con el celular o el correo de esa cuenta.": (
        "This ID already has an account. Sign in with that account's mobile or email.",
        "Este documento já tem uma conta. Entre com o celular ou o e-mail dessa conta.",
    ),
    "Tu documento ya está registrado y no se puede cambiar desde aquí. Escríbenos a soporte.": (
        "Your ID is already registered and can't be changed here. Write to support.",
        "Seu documento já está registrado e não pode ser mudado aqui. Escreva para o suporte.",
    ),
    "Revisa {}: debe tener entre {} y {} caracteres.": (
        "Check {0}: it must have between {1} and {2} characters.",
        "Confira {0}: deve ter entre {1} e {2} caracteres.",
    ),
    "Escríbelo como aparece en tu documento, sin números.": (
        "Enter it as it appears on your ID, with no numbers.",
        "Digite como aparece no documento, sem números.",
    ),
    "Escribe tus nombres y apellidos como están en tu documento.": (
        "Enter your first and last names as they appear on your ID.",
        "Digite seu nome e sobrenome como estão no documento.",
    ),
    "Usa letras, números, punto, guion o espacio en tu alias.": (
        "Use letters, numbers, dots, hyphens or spaces in your alias.",
        "Use letras, números, ponto, hífen ou espaço no seu apelido.",
    ),
    "Elige hasta {} intereses.": ("Choose up to {0} interests.", "Escolha até {0} interesses."),
    "Elige tus intereses de la lista de categorías.": (
        "Choose your interests from the category list.",
        "Escolha seus interesses na lista de categorias.",
    ),
    "Tu nombre no se puede cambiar porque tus boletos están a tu nombre. Si hay un error, abre un reclamo.": (
        "Your name can't be changed because your tickets are in your name. If there's a mistake, open a claim.",
        "Seu nome não pode ser mudado porque seus bilhetes estão no seu nome. Se houver um erro, abra uma reclamação.",
    ),
    "Ese ya es tu {}. Escribe uno nuevo.": (
        "That's already your {0}. Enter a new one.",
        "Esse já é o seu {0}. Digite um novo.",
    ),
    "Ese {} ya es de otra cuenta. Usa otro o ingresa con esa cuenta.": (
        "That {0} belongs to another account. Use a different one or sign in with that account.",
        "Esse {0} já é de outra conta. Use outro ou entre com essa conta.",
    ),
    "Ese dato ya es de otra cuenta. Usa otro.": (
        "That already belongs to another account. Use a different one.",
        "Esse dado já é de outra conta. Use outro.",
    ),
    "No encontramos ese dispositivo en tu cuenta.": (
        "We couldn't find that device in your account.",
        "Não encontramos esse aparelho na sua conta.",
    ),
    "No puedes eliminar tu cuenta mientras tengas boletos por sortear, un premio por reclamar o una reserva activa. "
    "Cuando terminen, vuelve a intentarlo.": (
        "You can't delete your account while you have tickets in an upcoming draw, a prize to claim or an active "
        "reservation. Try again once they're finished.",
        "Você não pode excluir sua conta enquanto tiver bilhetes a sortear, um prêmio a resgatar ou uma reserva ativa. "
        "Quando terminarem, tente de novo.",
    ),
    "No puedes eliminar tu cuenta mientras tengas rifas en curso. Escríbenos a soporte.": (
        "You can't delete your account while you have raffles in progress. Write to support.",
        "Você não pode excluir sua conta enquanto tiver rifas em andamento. Escreva para o suporte.",
    ),
    "Por ahora Clover no está disponible en ese país.": (
        "Clover isn't available in that country yet.",
        "Por enquanto, o Clover não está disponível nesse país.",
    ),
    "Elige un idioma de la lista: español, inglés o portugués.": (
        "Choose a language from the list: Spanish, English or Portuguese.",
        "Escolha um idioma da lista: espanhol, inglês ou português.",
    ),
    "No encontramos ese texto.": ("We couldn't find that text.", "Não encontramos esse texto."),
    "Hay una versión más nueva de este texto. Léela antes de aceptar.": (
        "There's a newer version of this text. Read it before accepting.",
        "Há uma versão mais nova deste texto. Leia antes de aceitar.",
    ),
    # ---- Registro para jugar ------------------------------------------------------------------------------------
    "Para jugar en Clover debes tener {} años o más. No podemos registrar a menores de edad.": (
        "You must be {0} or older to play on Clover. We can't register minors.",
        "Para jogar no Clover você precisa ter {0} anos ou mais. Não podemos registrar menores de idade.",
    ),
    "Todavía no podemos leer tu documento automáticamente. Escribe tus datos a mano.": (
        "We can't read your ID automatically yet. Enter your details by hand.",
        "Ainda não conseguimos ler seu documento automaticamente. Digite seus dados.",
    ),
    "Sube las fotos del documento antes de leerlas.": (
        "Upload the photos of your ID first.",
        "Envie primeiro as fotos do documento.",
    ),
    "Manda una o dos fotos del documento (frente y reverso).": (
        "Send one or two photos of your ID (front and back).",
        "Envie uma ou duas fotos do documento (frente e verso).",
    ),
    "Esa lectura ya no está. Vuelve a tomar las fotos.": (
        "That scan is no longer available. Take the photos again.",
        "Essa leitura não está mais disponível. Tire as fotos de novo.",
    ),
    "Di dónde naciste.": ("Tell us where you were born.", "Diga onde você nasceu."),
    "Di dónde se expidió tu documento.": ("Tell us where your ID was issued.", "Diga onde seu documento foi emitido."),
    "No encontramos ese municipio (código DANE de 5 dígitos).": (
        "We couldn't find that municipality (5-digit DANE code).",
        "Não encontramos esse município (código DANE de 5 dígitos).",
    ),
    "Falta un dato obligatorio del registro.": (
        "A required registration detail is missing.",
        "Falta um dado obrigatório do cadastro.",
    ),
    "Ese documento ya está registrado en otra cuenta.": (
        "That ID is already registered to another account.",
        "Esse documento já está registrado em outra conta.",
    ),
    "Tus boletos están a nombre de otro documento. Escríbenos para cambiarlo.": (
        "Your tickets are under a different ID. Write to us to change it.",
        "Seus bilhetes estão em nome de outro documento. Escreva para nós para mudar.",
    ),
    "Completa tu registro antes de confirmarlo.": (
        "Complete your registration before confirming it.",
        "Complete seu cadastro antes de confirmar.",
    ),
    "Tu documento está vencido. Actualiza tus datos.": (
        "Your ID has expired. Update your details.",
        "Seu documento está vencido. Atualize seus dados.",
    ),
    "Tu documento está vencido. Actualiza tus datos para comprar.": (
        "Your ID has expired. Update your details to buy.",
        "Seu documento está vencido. Atualize seus dados para comprar.",
    ),
    "Tu documento está vencido. Renuévalo para jugar.": (
        "Your ID has expired. Renew it to play.",
        "Seu documento está vencido. Renove para jogar.",
    ),
    "Antes de tu primera compra completa tu registro de jugador. Puedes escanear tu documento.": (
        "Complete your player registration before your first purchase. You can scan your ID.",
        "Antes da primeira compra, complete seu cadastro de jogador. Você pode escanear seu documento.",
    ),
    "Han pasado 12 meses desde que confirmaste tus datos. Revísalos para seguir comprando.": (
        "It's been 12 months since you confirmed your details. Check them to keep buying.",
        "Já se passaram 12 meses desde que você confirmou seus dados. Confira para continuar comprando.",
    ),
    "Para comprar necesitamos tu ubicación. Activa el permiso de ubicación e inténtalo de nuevo.": (
        "We need your location so you can buy. Turn on location permission and try again.",
        "Para comprar, precisamos da sua localização. Ative a permissão de localização e tente de novo.",
    ),
    # ---- Rifas, números y compra --------------------------------------------------------------------------------
    "No encontramos esa rifa.": ("We couldn't find that raffle.", "Não encontramos essa rifa."),
    "Elige un grupo de la lista de categorías.": (
        "Choose a group from the category list.",
        "Escolha um grupo da lista de categorias.",
    ),
    "Elige una categoría de la lista: {}.": (
        "Choose a category from the list: {0}.",
        "Escolha uma categoria da lista: {0}.",
    ),
    "Esa lotería no está habilitada.": ("That lottery isn't available.", "Essa loteria não está disponível."),
    "Esta rifa solo se vende {}.{} Puedes verla, pero no comprarla.": (
        "This raffle is only sold {0}.{1} You can view it, but you can't buy.",
        "Esta rifa só é vendida {0}.{1} Você pode ver, mas não comprar.",
    ),
    "Esta rifa solo se vende {}. Para comprar, activa tu ubicación o completa el municipio en tu registro.": (
        "This raffle is only sold {0}. To buy, turn on your location or add your municipality to your registration.",
        "Esta rifa só é vendida {0}. Para comprar, ative sua localização ou complete o município no seu cadastro.",
    ),
    "Esta rifa va de {} a {}.": ("This raffle goes from {0} to {1}.", "Esta rifa vai de {0} a {1}."),
    "Puedes elegir hasta {} números por compra.": (
        "You can choose up to {0} numbers per purchase.",
        "Você pode escolher até {0} números por compra.",
    ),
    "En esta rifa la compra mínima es de {} boletos ({}). Llevas {}: elige {} más.": (
        "In this raffle the minimum purchase is {0} tickets ({1}). You have {2}: choose {3} more.",
        "Nesta rifa a compra mínima é de {0} bilhetes ({1}). Você tem {2}: escolha mais {3}.",
    ),
    "Elige al menos un número.": ("Choose at least one number.", "Escolha pelo menos um número."),
    "Elegiste el {} más de una vez.": ("You chose {0} more than once.", "Você escolheu o {0} mais de uma vez."),
    "No quedan suficientes números disponibles en esta rifa.": (
        "There aren't enough numbers left in this raffle.",
        "Não há números suficientes disponíveis nesta rifa.",
    ),
    "Esta rifa no está en venta.": ("This raffle isn't on sale.", "Esta rifa não está à venda."),
    "Las ventas de esta rifa cerraron el {}.": (
        "Sales for this raffle closed on {0}.",
        "As vendas desta rifa fecharam em {0}.",
    ),
    "Las cuentas del panel no pueden comprar boletos.": (
        "Staff accounts can't buy tickets.",
        "As contas do painel não podem comprar bilhetes.",
    ),
    "No puedes comprar boletos de tu propia rifa.": (
        "You can't buy tickets for your own raffle.",
        "Você não pode comprar bilhetes da sua própria rifa.",
    ),
    "No encontramos esa reserva.": ("We couldn't find that reservation.", "Não encontramos essa reserva."),
    "Tu reserva venció. Vuelve a elegir tus números.": (
        "Your reservation expired. Choose your numbers again.",
        "Sua reserva venceu. Escolha seus números de novo.",
    ),
    "Esta reserva ya no está activa.": (
        "This reservation is no longer active.",
        "Esta reserva não está mais ativa.",
    ),
    "Elige un medio de pago: {}.": ("Choose a payment method: {0}.", "Escolha uma forma de pagamento: {0}."),
    "Ese medio de pago no está disponible por ahora. Elige otro.": (
        "That payment method isn't available right now. Choose another one.",
        "Essa forma de pagamento não está disponível agora. Escolha outra.",
    ),
    "Elige un medio de pago de la lista.": (
        "Choose a payment method from the list.",
        "Escolha uma forma de pagamento da lista.",
    ),
    "Completa tus datos: el boleto queda a tu nombre. Usa los datos de tu documento.": (
        "Complete your details: the ticket will be in your name. Use the details on your ID.",
        "Complete seus dados: o bilhete fica no seu nome. Use os dados do seu documento.",
    ),
    "Ya hay un pago en curso para esta reserva. Espera su resultado.": (
        "There's already a payment in progress for this reservation. Wait for its result.",
        "Já há um pagamento em andamento para esta reserva. Espere o resultado.",
    ),
    "No encontramos ese pago.": ("We couldn't find that payment.", "Não encontramos esse pagamento."),
    "Solo quien paga puede completar este pago.": (
        "Only the person paying can complete this payment.",
        "Só quem paga pode concluir este pagamento.",
    ),
    "Este pago se hace en la página de la pasarela.": (
        "This payment is made on the payment provider's page.",
        "Este pagamento é feito na página do provedor de pagamentos.",
    ),
    "Todavía no hay pasarela de pagos real configurada.": (
        "Payments aren't available yet.",
        "Os pagamentos ainda não estão disponíveis.",
    ),
    "No encontramos ese boleto.": ("We couldn't find that ticket.", "Não encontramos esse bilhete."),
    "Escribe el código completo: CLV-0000-XXXX.": (
        "Enter the full code: CLV-0000-XXXX.",
        "Digite o código completo: CLV-0000-XXXX.",
    ),
    "No encontramos ese código. Revisa que esté completo: CLV, cuatro cifras y cuatro letras o números. Si lo copiaste "
    "de un mensaje, compáralo con el talón del boleto.": (
        "We couldn't find that code. Check that it's complete: CLV, four digits and four letters or numbers. If you "
        "copied it from a message, compare it with the ticket stub.",
        "Não encontramos esse código. Confira se está completo: CLV, quatro dígitos e quatro letras ou números. Se "
        "você copiou de uma mensagem, compare com o canhoto do bilhete.",
    ),
    # ---- Archivos -----------------------------------------------------------------------------------------------
    "Todavía no podemos recibir ni entregar archivos. Inténtalo más tarde.": (
        "We can't receive or deliver files yet. Try again later.",
        "Ainda não conseguimos receber nem entregar arquivos. Tente mais tarde.",
    ),
    "No pudimos guardar ni leer el archivo ahora. Inténtalo más tarde.": (
        "We couldn't save or read the file right now. Try again later.",
        "Não conseguimos salvar nem ler o arquivo agora. Tente mais tarde.",
    ),
    "El archivo pesa más de {} MB. Sube uno más liviano.": (
        "The file is larger than {0} MB. Upload a smaller one.",
        "O arquivo tem mais de {0} MB. Envie um menor.",
    ),
    "Este archivo no es {}. Sube un archivo {}.": (
        "This file isn't {0}. Upload a {1} file.",
        "Este arquivo não é {0}. Envie um arquivo {1}.",
    ),
    "No pudimos guardar el archivo. Inténtalo de nuevo.": (
        "We couldn't save the file. Try again.",
        "Não conseguimos salvar o arquivo. Tente de novo.",
    ),
    "No encontramos ese archivo entre los tuyos, o no sirve para este paso. Súbelo de nuevo.": (
        "We couldn't find that file among yours, or it doesn't work for this step. Upload it again.",
        "Não encontramos esse arquivo entre os seus, ou ele não serve para este passo. Envie de novo.",
    ),
    "El archivo está vacío. Elige otro.": (
        "The file is empty. Choose another one.",
        "O arquivo está vazio. Escolha outro.",
    ),
    "Sube el archivo antes de guardarlo.": (
        "Upload the file before saving it.",
        "Envie o arquivo antes de salvar.",
    ),
    "Este archivo ya hace parte de algo que enviaste a revisión o de una entrega y no se puede borrar.": (
        "This file is already part of something you sent for review or of a delivery, so it can't be deleted.",
        "Este arquivo já faz parte de algo que você enviou para revisão ou de uma entrega e não pode ser apagado.",
    ),
    # ---- Cuenta de quien rifa -----------------------------------------------------------------------------------
    "Crea tu cuenta de rifador para seguir.": (
        "Create your organizer account to continue.",
        "Crie sua conta de organizador para continuar.",
    ),
    "Crea tu cuenta de rifador antes de crear una rifa.": (
        "Create your organizer account before creating a raffle.",
        "Crie sua conta de organizador antes de criar uma rifa.",
    ),
    "Ya tienes una cuenta de rifador. Sigue desde Inicio.": (
        "You already have an organizer account. Continue from Home.",
        "Você já tem uma conta de organizador. Continue pelo Início.",
    ),
    "Elige si rifas como persona natural o jurídica.": (
        "Choose whether you organize raffles as an individual or a company.",
        "Escolha se você faz rifas como pessoa física ou jurídica.",
    ),
    "Escribe el NIT.": ("Enter the NIT (company tax ID).", "Digite o NIT (identificação fiscal da empresa)."),
    "Escribe tu nombre completo.": ("Enter your full name.", "Digite seu nome completo."),
    "Escribe tu número de cédula.": ("Enter your ID number.", "Digite o número da sua cédula."),
    "Escribe la razón social.": ("Enter the company name.", "Digite a razão social."),
    "Escribe el nombre del representante legal.": (
        "Enter the legal representative's name.",
        "Digite o nome do representante legal.",
    ),
    "Escribe la cédula del representante legal.": (
        "Enter the legal representative's ID number.",
        "Digite a cédula do representante legal.",
    ),
    "Escribe la cédula del representante.": (
        "Enter the representative's ID number.",
        "Digite a cédula do representante.",
    ),
    "Revisa la cédula: escribe solo los números, sin letras.": (
        "Check the ID number: enter digits only, no letters.",
        "Confira a cédula: digite só os números, sem letras.",
    ),
    "Este NIT ya tiene una cuenta de rifador. Si es tu empresa, escríbenos.": (
        "This NIT already has an organizer account. If it's your company, write to us.",
        "Este NIT já tem uma conta de organizador. Se é sua empresa, escreva para nós.",
    ),
    "Esta cédula ya tiene una cuenta de rifador. Ingresa con esa cuenta o escríbenos.": (
        "This ID already has an organizer account. Sign in with that account or write to us.",
        "Esta cédula já tem uma conta de organizador. Entre com essa conta ou escreva para nós.",
    ),
    "Con estos datos no podemos crear una cuenta nueva. Revísalos, ingresa con la cuenta que ya tienes o escríbenos.": (
        "We can't create a new account with these details. Check them, sign in with your existing account or write to "
        "us.",
        "Não podemos criar uma conta nova com estes dados. Confira, entre com a conta que você já tem ou escreva para "
        "nós.",
    ),
    "Si ya tienes cuenta, el código te lleva a ella.": (
        "If you already have an account, the code takes you to it.",
        "Se você já tem conta, o código leva você até ela.",
    ),
    "Sube el certificado de Cámara de Comercio.": (
        "Upload the Chamber of Commerce certificate.",
        "Envie o certificado da Câmara de Comércio.",
    ),
    "Confirma que eres mayor de {} años para seguir.": (
        "Confirm that you're over {0} to continue.",
        "Confirme que você tem mais de {0} anos para continuar.",
    ),
    "Acepta los términos para seguir.": ("Accept the terms to continue.", "Aceite os termos para continuar."),
    "Autoriza el tratamiento de datos para seguir.": (
        "Authorize the processing of your data to continue.",
        "Autorize o tratamento de dados para continuar.",
    ),
    "Tu identidad ya está verificada. No tienes que repetirla.": (
        "Your identity is already verified. You don't need to do it again.",
        "Sua identidade já está verificada. Você não precisa repetir.",
    ),
    "Ya estamos revisando tu identidad. Te avisamos apenas tengamos respuesta.": (
        "We're already reviewing your identity. We'll let you know as soon as we have an answer.",
        "Já estamos analisando sua identidade. Avisaremos assim que tivermos uma resposta.",
    ),
    "Completa los cuatro pasos para enviar.": (
        "Complete all four steps to submit.",
        "Complete os quatro passos para enviar.",
    ),
    "No puedes enviar otra verificación con estos datos. Si crees que es un error, escríbenos.": (
        "You can't submit another verification with these details. If you think this is a mistake, write to us.",
        "Você não pode enviar outra verificação com estes dados. Se acha que é um erro, escreva para nós.",
    ),
    "La verificación de identidad todavía no está disponible. Falta contratar e integrar el proveedor de identidad.": (
        "Identity verification isn't available yet.",
        "A verificação de identidade ainda não está disponível.",
    ),
    "Elige el banco.": ("Choose the bank.", "Escolha o banco."),
    "Elige si es de ahorros o corriente.": (
        "Choose whether it's a savings or checking account.",
        "Escolha se é conta poupança ou corrente.",
    ),
    "Escribe el número de cuenta completo.": ("Enter the full account number.", "Digite o número completo da conta."),
    "Los números de cuenta no coinciden. Revísalos.": (
        "The account numbers don't match. Check them.",
        "Os números da conta não coincidem. Confira.",
    ),
    "Sube la certificación bancaria.": ("Upload the bank certificate.", "Envie o certificado bancário."),
    "El número de la certificación termina en {} y el que escribiste termina en {}. Revisa los dos.": (
        "The number on the certificate ends in {0} and the one you entered ends in {1}. Check both.",
        "O número do certificado termina em {0} e o que você digitou termina em {1}. Confira os dois.",
    ),
    "Escribe el código que te enviamos.": ("Enter the code we sent you.", "Digite o código que enviamos."),
    "Ya registraste tu cuenta bancaria.": (
        "You've already registered your bank account.",
        "Você já registrou sua conta bancária.",
    ),
    "Aún no registras tu cuenta bancaria.": (
        "You haven't registered your bank account yet.",
        "Você ainda não registrou sua conta bancária.",
    ),
    "Corrige tu cuenta bancaria antes de enviar la rifa a revisión.": (
        "Correct your bank account before sending the raffle for review.",
        "Corrija sua conta bancária antes de enviar a rifa para revisão.",
    ),
    "Máximo {} caracteres. Llevas {}.": (
        "Maximum {0} characters. You have {1}.",
        "Máximo de {0} caracteres. Você tem {1}.",
    ),
    "Quita el número de teléfono. Los datos de contacto no se publican en Clover.": (
        "Remove the phone number. Contact details aren't published on Clover.",
        "Tire o número de telefone. Dados de contato não são publicados no Clover.",
    ),
    "Quita el enlace. Tu perfil no puede llevar enlaces.": (
        "Remove the link. Your profile can't include links.",
        "Tire o link. Seu perfil não pode ter links.",
    ),
    # ---- Crear una rifa -----------------------------------------------------------------------------------------
    "Tu rifa está «{}» y ya no se puede editar.": (
        "Your raffle is “{0}” and can no longer be edited.",
        "Sua rifa está “{0}” e não pode mais ser editada.",
    ),
    "Tu rifa está «{}» y ya no se puede descartar. Solo se descartan los borradores.": (
        "Your raffle is “{0}” and can no longer be discarded. Only drafts can be discarded.",
        "Sua rifa está “{0}” e não pode mais ser descartada. Só rascunhos podem ser descartados.",
    ),
    "Puedes subir hasta {} fotos.": ("You can upload up to {0} photos.", "Você pode enviar até {0} fotos."),
    "El precio debe ser mayor que $ 0.": (
        "The price must be more than $ 0.",
        "O preço deve ser maior que $ 0.",
    ),
    "El valor del premio debe ser mayor que $ 0.": (
        "The prize value must be more than $ 0.",
        "O valor do prêmio deve ser maior que $ 0.",
    ),
    "Las rifas pueden tener {} boletos.": (
        "Raffles can have {0} tickets.",
        "As rifas podem ter {0} bilhetes.",
    ),
    "La fecha del sorteo debe estar a más de {} días de hoy. La primera posible es el {}.": (
        "The draw date must be more than {0} days from today. The earliest possible date is {1}.",
        "A data do sorteio deve ser daqui a mais de {0} dias. A primeira possível é {1}.",
    ),
    "La {} juega los {}. Elige otra fecha.": (
        "{0} is drawn on {1}. Choose another date.",
        "A {0} corre {1}. Escolha outra data.",
    ),
    "El sorteo con número aleatorio se hace entre las {} y las {}, hora de Colombia. Elige otra hora.": (
        "Random-number draws take place between {0} and {1}, Colombia time. Choose another time.",
        "O sorteio com número aleatório é feito entre {0} e {1}, no horário da Colômbia. Escolha outra hora.",
    ),
    "Con lotería, la hora del sorteo es la de la lotería.": (
        "With a lottery, the draw time is the lottery's own time.",
        "Com loteria, o horário do sorteio é o da loteria.",
    ),
    "Esta rifa se sortea con número aleatorio: no lleva lotería. Para usar una, cambia primero el tipo de sorteo.": (
        "This raffle is drawn with a random number, so it doesn't use a lottery. To use one, change the draw type "
        "first.",
        "Esta rifa é sorteada com número aleatório: não usa loteria. Para usar uma, mude primeiro o tipo de sorteio.",
    ),
    "Por ahora Clover solo vende en Colombia.": (
        "For now, Clover only sells in Colombia.",
        "Por enquanto, o Clover só vende na Colômbia.",
    ),
    "Elige dónde se vende: municipios, departamentos o todo el país.": (
        "Choose where it's sold: municipalities, departments or the whole country.",
        "Escolha onde é vendida: municípios, departamentos ou todo o país.",
    ),
    "Elige al menos un municipio.": ("Choose at least one municipality.", "Escolha pelo menos um município."),
    "Elige al menos un departamento.": ("Choose at least one department.", "Escolha pelo menos um departamento."),
    "Esta rifa ya se publicó: el lugar donde se vende no cambia.": (
        "This raffle is already published, so where it's sold can't change.",
        "Esta rifa já foi publicada: o lugar onde é vendida não muda.",
    ),
    "Esta rifa es de un solo premio. Cámbiala a combo para agregar otros.": (
        "This raffle has a single prize. Change it to a bundle to add more.",
        "Esta rifa tem um só prêmio. Mude para combo para adicionar outros.",
    ),
    "No encontramos ese premio en la rifa.": (
        "We couldn't find that prize in the raffle.",
        "Não encontramos esse prêmio na rifa.",
    ),
    "Llegaste a los {} premios, el máximo.": (
        "You've reached {0} prizes, the maximum.",
        "Você chegou a {0} prêmios, o máximo.",
    ),
    "Un combo no lleva dinero, ni como parte ni a cambio.": (
        "A bundle can't include money, either as part of it or instead of it.",
        "Um combo não leva dinheiro, nem como parte nem em troca.",
    ),
    "Este combo tiene {} premios. Quita los demás y deja uno solo.": (
        "This bundle has {0} prizes. Remove the others and leave just one.",
        "Este combo tem {0} prêmios. Tire os outros e deixe só um.",
    ),
    "El premio debe ser nuevo.": ("The prize must be new.", "O prêmio deve ser novo."),
    "Un inmueble con hipoteca, embargo u otra limitación no se puede rifar.": (
        "A property with a mortgage, lien or other restriction can't be raffled.",
        "Um imóvel com hipoteca, penhora ou outra restrição não pode ser rifado.",
    ),
    "Marca las dos casillas para seguir.": (
        "Tick both boxes to continue.",
        "Marque as duas caixas para continuar.",
    ),
    "Esta rifa ya se envió a revisión.": (
        "This raffle has already been sent for review.",
        "Esta rifa já foi enviada para revisão.",
    ),
    "Esta rifa no paga nada por adelantado. Envíala a revisión.": (
        "This raffle doesn't pay anything upfront. Send it for review.",
        "Esta rifa não paga nada adiantado. Envie para revisão.",
    ),
    "Esta rifa ya está pagada. No tienes que pagar de nuevo.": (
        "This raffle is already paid. You don't need to pay again.",
        "Esta rifa já está paga. Você não precisa pagar de novo.",
    ),
    "Esta rifa no tiene observaciones por corregir.": (
        "This raffle has nothing to correct.",
        "Esta rifa não tem observações a corrigir.",
    ),
    "Ya pasó el cierre de ventas de esta rifa. No se puede publicar.": (
        "Sales for this raffle have already closed. It can't be published.",
        "O fechamento das vendas desta rifa já passou. Não pode ser publicada.",
    ),
    # ---- Premios y entregas -------------------------------------------------------------------------------------
    "No encontramos ese premio entre tus boletos.": (
        "We couldn't find that prize among your tickets.",
        "Não encontramos esse prêmio entre seus bilhetes.",
    ),
    "Ese boleto no tiene un premio por reclamar.": (
        "That ticket has no prize to claim.",
        "Esse bilhete não tem prêmio a resgatar.",
    ),
    "La entrega está en pausa mientras Clover revisa un caso. Te avisamos cuando siga.": (
        "The delivery is on hold while Clover reviews a case. We'll let you know when it continues.",
        "A entrega está em pausa enquanto o Clover analisa um caso. Avisaremos quando continuar.",
    ),
    "El plazo para reclamar venció el {}. Si crees que es un error, abre un reclamo.": (
        "The deadline to claim was {0}. If you think this is a mistake, open a claim.",
        "O prazo para resgatar venceu em {0}. Se acha que é um erro, abra uma reclamação.",
    ),
    "Tu identidad ya está en revisión o verificada. No hace falta enviarla de nuevo.": (
        "Your identity is already under review or verified. You don't need to send it again.",
        "Sua identidade já está em análise ou verificada. Não precisa enviar de novo.",
    ),
    "Escribe la dirección completa, con ciudad.": (
        "Enter the full address, including the city.",
        "Digite o endereço completo, com a cidade.",
    ),
    "Ya enviaste tu propuesta. Te avisamos cuando el rifador responda.": (
        "You already sent your proposal. We'll let you know when the organizer replies.",
        "Você já enviou sua proposta. Avisamos quando o organizador responder.",
    ),
    "Podrás proponer la fecha cuando verifiquemos tu identidad.": (
        "You can suggest a date once we verify your identity.",
        "Você poderá propor a data quando verificarmos sua identidade.",
    ),
    "Podrás coordinar la entrega cuando Clover verifique a quien ganó.": (
        "You can arrange the delivery once Clover verifies the winner.",
        "Você poderá combinar a entrega quando a Clover verificar quem ganhou.",
    ),
    "La entrega ya no se puede reprogramar en este paso.": (
        "The delivery can't be rescheduled at this step.",
        "A entrega não pode mais ser remarcada nesta etapa.",
    ),
    "Clover ya compró tu premio y acuerda la entrega contigo.": (
        "Clover already bought your prize and will arrange the delivery with you.",
        "A Clover já comprou seu prêmio e combina a entrega com você.",
    ),
    "No hay una propuesta de quien ganó por aceptar.": (
        "There's no proposal from the winner to accept.",
        "Não há proposta de quem ganhou para aceitar.",
    ),
    "Esta entrega ya se cerró. Si algo salió mal, abre un reclamo.": (
        "This delivery is already closed. If something went wrong, open a claim.",
        "Esta entrega já foi encerrada. Se algo deu errado, abra uma reclamação.",
    ),
    "Las ventas están suspendidas por ahora. Tus boletos y los sorteos siguen igual. Inténtalo de nuevo más tarde.": (
        "Sales are paused for now. Your tickets and the draws stay the same. Try again later.",
        "As vendas estão suspensas por enquanto. Seus bilhetes e os sorteios seguem iguais. Tente mais tarde.",
    ),
    "Escribe el mensaje.": (
        "Write the message.",
        "Escreva a mensagem.",
    ),
    "Cuéntanos un poco más: escribe al menos {} caracteres.": (
        "Tell us a bit more: write at least {0} characters.",
        "Conte um pouco mais: escreva pelo menos {0} caracteres.",
    ),
    "El texto no puede pasar de {} caracteres.": (
        "The text can't be longer than {0} characters.",
        "O texto não pode passar de {0} caracteres.",
    ),
    "No hay una propuesta del rifador por aceptar.": (
        "There's no proposal from the organizer to accept.",
        "Não há proposta do organizador para aceitar.",
    ),
    "Elige una de las franjas disponibles.": (
        "Choose one of the available time slots.",
        "Escolha um dos horários disponíveis.",
    ),
    "Disponible cuando acuerden la entrega.": (
        "Available once you agree on the delivery.",
        "Disponível quando vocês combinarem a entrega.",
    ),
    "Sube la declaración firmada.": ("Upload the signed statement.", "Envie a declaração assinada."),
    "Ya recibimos la declaración. Clover la está revisando.": (
        "We've received the statement. Clover is reviewing it.",
        "Já recebemos a declaração. O Clover está analisando.",
    ),
    "Este premio ya no necesita código: está entregado o prescrito.": (
        "This prize no longer needs a code: it was delivered or has expired.",
        "Este prêmio não precisa mais de código: já foi entregue ou prescreveu.",
    ),
    "Ya entregaste tu código al recibir el premio.": (
        "You already gave your code when you received the prize.",
        "Você já deu seu código ao receber o prêmio.",
    ),
    "Ya confirmaste que recibiste el premio.": (
        "You've already confirmed that you received the prize.",
        "Você já confirmou que recebeu o prêmio.",
    ),
    "Podrás confirmarlo el día acordado para la entrega.": (
        "You can confirm it on the agreed delivery day.",
        "Você poderá confirmar no dia combinado para a entrega.",
    ),
    "Esta rifa no tiene foto.": (
        "This raffle has no photo.",
        "Esta rifa não tem foto.",
    ),
    "Esta rifa no tiene esa foto.": (
        "This raffle does not have that photo.",
        "Esta rifa não tem essa foto.",
    ),
    "Esta rifa no tiene un sorteo por delante.": (
        "This raffle has no upcoming draw.",
        "Esta rifa não tem um sorteio pela frente.",
    ),
    "El sorteo es hoy: ya no alcanzamos a recordártelo.": (
        "The draw is today: it is too late to remind you.",
        "O sorteio é hoje: não dá mais tempo de lembrar você.",
    ),
    "Escribe la dirección completa donde vives.": (
        "Enter your full home address.",
        "Escreva o endereço completo de onde você mora.",
    ),
}

# Datos del caso que son palabras en español y no un nombre ni un número.
FRAGMENTOS: dict[str, tuple[str, str]] = {
    "intento": ("attempt", "tentativa"),
    "intentos": ("attempts", "tentativas"),
    "correo": ("email", "e-mail"),
    "celular": ("mobile", "celular"),
    "nombres": ("first names", "nomes"),
    "apellidos": ("last names", "sobrenomes"),
    "alias": ("alias", "apelido"),
    "ciudad": ("city", "cidade"),
    "Todo el país": ("Nationwide", "Todo o país"),
    "en todo el país": ("nationwide", "em todo o país"),
    "Según tu ubicación, estás fuera de ese lugar.": (
        "According to your location, you're outside that area.",
        "Segundo sua localização, você está fora desse lugar.",
    ),
    "lunes": ("Mondays", "às segundas-feiras"),
    "martes": ("Tuesdays", "às terças-feiras"),
    "miércoles": ("Wednesdays", "às quartas-feiras"),
    "jueves": ("Thursdays", "às quintas-feiras"),
    "viernes": ("Fridays", "às sextas-feiras"),
    "sábados": ("Saturdays", "aos sábados"),
    "domingos": ("Sundays", "aos domingos"),
}
# Trozos que se arman con un nombre propio.
PREFIJOS: tuple[tuple[str, str, str], ...] = (
    (
        "Según tu registro, vives en ",
        "According to your registration, you live in ",
        "Segundo seu cadastro, você mora em ",
    ),
    (
        "Según tu ubicación, estás en ",
        "According to your location, you're in ",
        "Segundo sua localização, você está em ",
    ),
    ("en ", "in ", "em "),
)

# Mensajes que se arman con palabras internas: mejor una frase general que una mezcla de idiomas.
POR_CODIGO: dict[str, tuple[str, str]] = {
    "TRANSICION_NO_PERMITIDA": ("This can't be done at this stage.", "Isso não pode ser feito nesta etapa."),
}

# Mensajes que el código arma por partes (`boletos/servicio.py`, números que ya no están): la frase completa.
ARMADOS: dict[str, tuple[str, str]] = {
    "El {} ya se vendió.": ("{0} has already been sold.", "O {0} já foi vendido."),
    "El {} ya se vendió. Cercanos disponibles: {}.": (
        "{0} has already been sold. Available nearby: {1}.",
        "O {0} já foi vendido. Próximos disponíveis: {1}.",
    ),
    "El {} lo reservó otra persona.": ("Someone else reserved {0}.", "Outra pessoa reservou o {0}."),
    "El {} lo reservó otra persona. Cercanos disponibles: {}.": (
        "Someone else reserved {0}. Available nearby: {1}.",
        "Outra pessoa reservou o {0}. Próximos disponíveis: {1}.",
    ),
    "Tus números ya no están disponibles. Elige otros.": (
        "Your numbers are no longer available. Choose others.",
        "Seus números não estão mais disponíveis. Escolha outros.",
    ),
    "El {} lo reservó otra persona mientras elegías. Elige otros: la compra mínima es de {} boletos.": (
        "Someone else reserved {0} while you were choosing. Choose others: the minimum purchase is {1} tickets.",
        "Outra pessoa reservou o {0} enquanto você escolhia. Escolha outros: a compra mínima é de {1} bilhetes.",
    ),
    "Los números {} ya no están disponibles. Elige otros: la compra mínima es de {} boletos.": (
        "Numbers {0} are no longer available. Choose others: the minimum purchase is {1} tickets.",
        "Os números {0} não estão mais disponíveis. Escolha outros: a compra mínima é de {1} bilhetes.",
    ),
    "El {} lo reservó otra persona mientras elegías. ¿Quieres reservar solo {}?": (
        "Someone else reserved {0} while you were choosing. Do you want to reserve only {1}?",
        "Outra pessoa reservou o {0} enquanto você escolhia. Quer reservar só {1}?",
    ),
    "Los números {} ya no están disponibles. ¿Quieres reservar solo {}?": (
        "Numbers {0} are no longer available. Do you want to reserve only {1}?",
        "Os números {0} não estão mais disponíveis. Quer reservar só {1}?",
    ),
    "Las ventas están suspendidas por ahora. Tus boletos y los sorteos siguen igual. Inténtalo de nuevo más tarde.": (
        "Sales are paused for now. Your tickets and the draws are not affected. Please try again later.",
        "As vendas estão suspensas por enquanto. Seus bilhetes e os sorteios continuam iguais. Tente mais tarde.",
    ),
    "El {} es festivo: la {} juega el {}. Elige esa fecha.": (
        "{0} is a public holiday: {1} draws on {2}. Choose that date.",
        "{0} é feriado: a {1} joga em {2}. Escolha essa data.",
    ),
    "1 número ya no está disponible: {}. ¿Quieres reservar los otros {}?": (
        "1 number is no longer available: {0}. Do you want to reserve the other {1}?",
        "1 número não está mais disponível: {0}. Quer reservar os outros {1}?",
    ),
    "{} números ya no están disponibles: {}. ¿Quieres reservar los otros {}?": (
        "{0} numbers are no longer available: {1}. Do you want to reserve the other {2}?",
        "{0} números não estão mais disponíveis: {1}. Quer reservar os outros {2}?",
    ),
}
