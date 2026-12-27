# 0043: Deploy logo após o merge, pelo GitHub Actions

Status: aceito.

## Contexto
A VM já atualiza o site sozinha a cada 10 minutos (`tools/update_dashboard.sh`).
Queremos ver a versão no ar logo após o merge, com o resultado visível no repositório.

## Decisão
O workflow `deploy.yml` entra na VM por SSH a cada push na `main`. A chave dele é
restrita no `authorized_keys` a um único comando, que roda o mesmo atualizador.
Endereço, chave do host e chave privada ficam em segredos do repositório.

## Consequências
- Falha: se o SSH ou a atualização falhar, o job fica vermelho e o timer de 10 minutos continua valendo.
- Repetição: o atualizador tem trava e não faz nada quando já está na última versão.
- A chave não abre terminal nem roda outro comando.
