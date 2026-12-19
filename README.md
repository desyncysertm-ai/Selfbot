# Railway Discord Bot

A clean Discord bot starter using the official Discord bot API and `discord.js`.

This project is **not a selfbot** and does not log in to a personal Discord user account.

## Deploy on Railway

1. Upload the contents of this folder to a new GitHub repository.
2. In Railway, create a project using **Deploy from GitHub Repo**.
3. Select your repository.
4. Open your Railway service's **Variables** tab.
5. Add these variables:
   - `DISCORD_BOT_TOKEN` — the bot token from your Discord Developer Portal application.
   - `DISCORD_CLIENT_ID` — the application ID from the same application.
6. Deploy. Railway runs `npm start`.

## Local development

1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and fill in your local values.
4. Run `npm start`.

Do not commit `.env`, real tokens, webhook URLs containing secrets, or other credentials.

## Included command

- `/ping` — replies that the bot is online.

Invite the application to your server with the `bot` and `applications.commands` OAuth2 scopes. Grant only the permissions it needs.
