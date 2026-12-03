Compasso

Agenda pessoal e controle financeiro em uma única página, pensada para a rotina de psicólogos. Tons pastel, ondas suaves e foco em ser simples de usar.

Funciona direto no navegador, sem servidor e sem instalação. Os dados ficam salvos no próprio aparelho.

O que ele faz

Início

Saudação, o que está acontecendo agora e o próximo compromisso, com a hora de sair considerando o deslocamento.
Fluxo do dia com os deslocamentos e as janelas livres.
Lembretes: sessões sem pagamento registrado, valores a receber, sessões de amanhã, conflitos de horário e backup atrasado.
Próximos atendimentos dos próximos 7 dias.

Agenda

Visão por dia, semana e mês.
Compromissos, compromissos fixos (por dia da semana) e lazer.
Tempo de deslocamento em cada item, com detecção de conflitos.
Leitura do Google Calendar (somente leitura).

Pacientes

Cadastro com valor da sessão, telefone, local ou modalidade, dias, horário, frequência (semanal ou quinzenal) e deslocamento.
As sessões aparecem sozinhas na agenda.
Situação de cada sessão (agendada, realizada, faltou cobrando, faltou avisando), remarcação e cancelamento.
Botão para registrar o pagamento direto da sessão e botão Lembrar, que abre o WhatsApp com a mensagem pronta.
Horários livres nos próximos 7 dias, de acordo com a sua rotina de trabalho.

Finanças

Lançamentos de entrada por paciente, entrada por trabalho CLT e saídas com categoria.
Resumo do mês, previsão de receita, meta mensal e reserva estimada para impostos.
Gráfico de evolução dos últimos 6 meses.
Exportação em CSV (lançamentos e por paciente) e impressão ou PDF.

Ajustes

Conexão com o Google Calendar, backup e importação dos dados.
Avisos no navegador antes de sair para cada compromisso.
Nomes e termos editáveis, tema claro, escuro ou automático, senha de acesso.
Rotina de trabalho, categorias de saída, meta, porcentagem de impostos e texto da mensagem de lembrete.
Arquivos

Mantenha todos juntos na raiz do repositório:

Arquivo	Função
index.html	A plataforma inteira (visual e lógica)
manifest.json	Permite instalar como app no celular
sw.js	Faz o app abrir mesmo sem internet
icon.svg	Ícone do app e da aba
Como publicar no GitHub Pages
Crie um repositório no GitHub (sugestão de nome: compasso).
Envie os quatro arquivos para a raiz do repositório.
Vá em Settings → Pages.
Em Branch, escolha main e a pasta / (root), e salve.
Aguarde um ou dois minutos. O site fica em https://seu-usuario.github.io/compasso.

Para atualizar depois, basta substituir os arquivos no repositório.

Como conectar o Google Calendar

A plataforma só lê a sua agenda. Para isso você cria um identificador próprio no Google Cloud (é gratuito):

Acesse o Google Cloud Console e crie um projeto.
Em APIs e serviços → Biblioteca, ative a Google Calendar API.
Em Tela de permissão OAuth, configure o aplicativo (tipo externo) e, enquanto ele estiver em modo de teste, adicione o seu e-mail em Usuários de teste.
Em Credenciais → Criar credenciais → ID do cliente OAuth, escolha Aplicativo da Web.
Em Origens JavaScript autorizadas, informe apenas o endereço base do site, sem o nome do repositório: https://seu-usuario.github.io. Para testar no computador, adicione também http://localhost:8000.
Copie o ID do cliente (termina em .apps.googleusercontent.com).
No Compasso, abra Ajustes → Google Calendar, cole o ID, clique em Salvar e depois em Conectar.

O ID do cliente não é uma senha secreta, mas ele só funciona nas origens que você autorizou.

O login do Google vale por pouco tempo. Quando expirar, clique em Conectar de novo. Apenas eventos com horário marcado aparecem (eventos de dia inteiro são ignorados).

Como usar no dia a dia
Em Ajustes, defina seu horário e seus dias de trabalho.
Em Pacientes, cadastre cada paciente com dia, horário e valor.
Na Agenda, adicione compromissos, atividades fixas e lazer, informando o deslocamento quando houver.
No fim de cada atendimento, marque a situação da sessão e clique em Registrar pagamento. O valor vai para as Finanças.
Em Finanças, lance as demais entradas (inclusive de trabalho CLT) e as saídas, e acompanhe o mês.
Faça um backup de vez em quando em Ajustes → Baixar backup.
Instalar no celular

Abra o endereço do site no navegador do celular e use a opção Adicionar à tela inicial (ou Instalar aplicativo). Ele passa a abrir como um app.

Privacidade e limites
Os dados ficam salvos somente no navegador do aparelho em que você usa. Não há servidor nem sincronização entre aparelhos, então os dados do celular e do computador são separados. Use o backup para levar de um para o outro.
Se você limpar os dados do navegador, perde o que foi cadastrado. Por isso, mantenha backups recentes.
O código fica público no GitHub Pages, mas os seus dados não ficam no repositório. Mesmo assim, para mais cuidado, prefira um repositório privado, se o seu plano do GitHub permitir Pages em repositórios privados.
A senha de acesso bloqueia a tela ao abrir, mas não criptografa os dados guardados no navegador. Em computador compartilhado, use um perfil próprio do navegador.
Os avisos no navegador só funcionam com a página aberta.
O tempo de deslocamento é digitado por você; a plataforma não calcula rotas.
A reserva para impostos é uma estimativa por porcentagem definida por você. Confirme as regras e a alíquota com um contador.
O Compasso não substitui prontuário nem sistema de gestão clínica. Evite registrar informações clínicas dos pacientes na plataforma.
Solução de problemas
Problema	O que fazer
Aparece erro ao conectar com o Google	Confira se o endereço do site está em Origens JavaScript autorizadas (só o endereço base) e se o seu e-mail está em Usuários de teste
Os eventos do Google não aparecem	Clique em Conectar de novo; o login expira. Eventos de dia inteiro não são exibidos
Não chegam avisos	Permita as notificações para o site nas configurações do navegador e mantenha a página aberta
Esqueci a senha de acesso	Os dados continuam no navegador. Limpe os dados do site para remover a senha (isso apaga tudo, então use o backup para restaurar)
O app instalado não atualiza	Feche e abra de novo, ou remova e instale outra vez
Personalização

Quase tudo pode ser ajustado em Ajustes: nomes dos termos, categorias de saída, meta mensal, porcentagem de impostos, texto da mensagem de lembrete e tema. As cores ficam no início do index.html, na área de variáveis do :root.
