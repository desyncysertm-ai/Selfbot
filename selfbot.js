const fs = require("fs");
const fetch = globalThis.fetch || ((...args) => import('node-fetch').then(({ default: fetch }) => fetch(...args)));

const { Client } = require("discord.js-selfbot-v13");
const TwoCaptcha = require("@2captcha/captcha-solver");
const express = require('express');

// Helper function for deep merging objects
function deepMerge(target, source) {
  for (const key in source) {
    if (source.hasOwnProperty(key)) {
      if (typeof source[key] === 'object' && source[key] !== null && !Array.isArray(source[key]) && typeof target[key] === 'object' && target[key] !== null && !Array.isArray(target[key])) {
        target[key] = deepMerge(target[key] || {}, source[key]);
      } else {
        target[key] = source[key];
      }
    }
  }
  return target;
}

// ===========================================
// MULTI-TOKEN HOSTING CONFIGURATION
// Tokens are read from Railway → Variables, never hardcoded here.
// Set either:
//   DISCORD_TOKENS    = token1,token2,token3   (comma or newline separated)
// or:
//   DISCORD_TOKEN_1, DISCORD_TOKEN_2, ...       (numbered variables)
// ===========================================
const TOKENS = (
  process.env.DISCORD_TOKENS
    ? process.env.DISCORD_TOKENS.split(/[\s,]+/)
    : Object.keys(process.env)
        .filter((k) => /^DISCORD_TOKEN_\d+$/.test(k))
        .sort((a, b) => Number(a.split("_").pop()) - Number(b.split("_").pop()))
        .map((k) => process.env[k])
)
  .map((t) => (t || "").trim().replace(/^["']|["']$/g, ""))
  .filter((t) => t.length > 10);

if (TOKENS.length === 0) {
  console.error(
    "No valid Discord tokens found! Set DISCORD_TOKENS or DISCORD_TOKEN_1, DISCORD_TOKEN_2, ... in Railway Variables."
  );
  process.exit(1);
}

// Bot branding
const BOT_NAME = "eli's enhanced selfbot";
const CAPTCHA_API_KEY = process.env.CAPTCHA_API_KEY || "YOUR_2CAPTCHA_API_KEY"; // Replace with your 2Captcha API key
const solver = new TwoCaptcha.Solver(CAPTCHA_API_KEY);
const WATERMARK = "**made by @20cfgs**";

// Global state variables
const clients = new Map();
const authorizedUsers = new Set();
const deletedMessages = new Map();
const performanceStats = {
  startTime: Date.now(),
  commandsExecuted: 0,
  messagesProcessed: 0,
  dmsSent: 0,
  errorsHandled: 0,
};

// Feature state
let outlastActive = new Map(); 
let testimonyActive = new Map(); 
let gcRenameActive = new Map(); 
let autoReplyActive = new Map(); 
let multiReactActive = new Map(); 
let rpcActive = new Map(); 
let statusActive = new Map(); 
let bioActive = new Map(); 
let reactActive = new Set(); 
let reactToActive = new Map(); 
let antiAfkActive = new Set(); 
let antiGcActive = new Set(); 
let autoBoldActive = new Set(); 
let autoDeleteActive = new Map(); 
let vcActive = new Map(); 
let annoyActive = new Set(); 
let copycatActive = new Set(); 
let gagspamActive = new Map();

// ===========================================
// SNIPER CONFIGURATION & STATE
// ===========================================
let sniperConfig = {
   tokens: {
      main: TOKENS[0] || '',
      alts: [],
   },
   mode: 'both',
   status: {
      main: 'default',
      alts: 'default'
   },
   nitro: {
      max: 2,
      cooldown: 24,
      dm: {
         delay: 10
      },
      blacklistedChannels: []
   },
   giveaway: {
      enabled: true,
      delay: 10,
      dm: true,
      dmMessages: [
         'Hey i won the giveaway',
         'can i get my prize?'
      ],
      dmDelay: 25,
      messageDelay: 2,
      blacklistedWords: [
         'bot',
         'test',
         'ban'
      ],
      whitelistOnly: false,
      whitelistedWords: [
         'nitro'
      ],
      blacklistedServers: [1516267059670155495],
      whitelistServersOnly: false,
      whitelistedServers: [
        '1517557210668994751'
      ],
      prizeLength: {
         min: 3,
         max: null
      }
   },
   invite: {
      enabled: false,
      delay: {
         min: 10,
         max: 20
      },
      members: {
         min: 1500,
         max: 500000
      },
      max: 10,
      cooldown: 6,
      queue: true,
      onlyAlts: true
   },
   webhook: {
      url: 'https://discord.com/api/webhooks/1520914815730847875/RTi8yS_i6fKyhxQp8JpxZFvGJQaF82hWdxRn2LBEXaEiWYaSFUnJ3pg3C9XCGps2wH-_',
      enabled: {
         codeInvalid: true,
         codeAlreadyRedeemed: false,
         codeSuccess: true,
         giveawayEntered: true,
         giveawayWin: true,
         inviteJoin: true,
         inviteFail: false
      },
      mentionEveryone: {
         codeInvalid: false,
         codeAlreadyRedeemed: false,
         codeSuccess: true,
         giveawayEntered: false,
         giveawayWin: true,
         inviteJoin: true,
         inviteFail: false
      }
   },
   log: true
};

const sniperState = {
  nitroSniped: 0,
  nitroCooldownEnd: 0,
  invitesJoined: 0,
  inviteCooldownEnd: 0,
  redeemedCodes: new Set(),
  joinedGiveaways: new Set(),
};

// Helper for Webhook
async function sendWebhook(event, data) {
  if (!sniperConfig.webhook.url || !sniperConfig.webhook.enabled[event]) return;
  const mention = sniperConfig.webhook.mentionEveryone[event] ? "@everyone " : "";
  const payload = {
    content: mention + `**[Sniper Event: ${event}]**`,
    embeds: [{
      title: data.title || "Sniper Notification",
      description: data.description || "",
      color: data.color || 0x00ff00,
      timestamp: new Date(),
      footer: { text: BOT_NAME }
    }]
  };
  try {
    await fetch(sniperConfig.webhook.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  } catch (e) { console.error("Webhook error:", e); }
}

// Nitro Sniper Logic
async function handleNitro(message, code) {
  if (sniperState.redeemedCodes.has(code)) return;
  if (sniperConfig.nitro.blacklistedChannels.includes(message.channel.id)) return;

  if (Date.now() < sniperState.nitroCooldownEnd) {
    if (sniperConfig.log) console.log(`[Nitro] Cooldown active, skipping ${code}`);
    return;
  }

  sniperState.redeemedCodes.add(code);
  const startTime = Date.now();

  const redeemToken = (sniperConfig.mode === 'alts') ? message.client.token : (sniperConfig.tokens.main || message.client.token);

  try {
    const res = await fetch(`https://discord.com/api/v9/entitlements/gift-codes/${code}/redeem`, {
      method: 'POST',
      headers: { 'Authorization': redeemToken, 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel_id: message.channel.id })
    });
    const data = await res.json();
    const elapsed = Date.now() - startTime;

    if (res.ok) {
      sniperState.nitroSniped++;
      const type = data.subscription_plan ? data.subscription_plan.name : "Nitro";
      console.log(`[Nitro] Successfully sniped ${type} in ${elapsed}ms!`);
      sendWebhook('codeSuccess', { title: "Nitro Sniped!", description: `Code: ${code}\nType: ${type}\nTime: ${elapsed}ms`, color: 0x00ff00 });

      if (sniperState.nitroSniped >= sniperConfig.nitro.max) {
        sniperState.nitroCooldownEnd = Date.now() + (sniperConfig.nitro.cooldown * 3600000);
        console.log(`[Nitro] Max sniped reached. Cooldown for ${sniperConfig.nitro.cooldown}h.`);
      }
    } else {
      const msg = data.message || "Unknown error";
      if (msg.includes("already redeemed")) {
        sendWebhook('codeAlreadyRedeemed', { title: "Nitro Fail", description: `Code: ${code}\nError: Already Redeemed`, color: 0xffff00 });
      } else {
        sendWebhook('codeInvalid', { title: "Nitro Fail", description: `Code: ${code}\nError: ${msg}`, color: 0xff0000 });
      }
    }
  } catch (e) { console.error("[Nitro] Redemption error:", e); }
}

// Giveaway Sniper Logic
async function handleGiveaway(message) {
  if (!sniperConfig.giveaway.enabled) return;
  if (!message.guild || !message.guildId) return; 
  if (sniperConfig.giveaway.blacklistedServers.includes(message.guildId)) return;
  if (sniperConfig.giveaway.whitelistServersOnly && !sniperConfig.giveaway.whitelistedServers.includes(message.guildId)) return;

  const isGiveaway = message.embeds.some(e => 
    (e.title && e.title.toLowerCase().includes("giveaway")) || 
    (e.description && e.description.toLowerCase().includes("react with")) ||
    (e.author && e.author.name && e.author.name.toLowerCase().includes("giveaway"))
  );

  if (!isGiveaway) return;

  const prize = message.embeds[0]?.title || message.embeds[0]?.description || "Unknown Prize";
  const lowerPrize = prize.toLowerCase();

  if (sniperConfig.giveaway.prizeLength.min && prize.length < sniperConfig.giveaway.prizeLength.min) return;
  if (sniperConfig.giveaway.blacklistedWords.some(w => lowerPrize.includes(w.toLowerCase()))) return;
  if (sniperConfig.giveaway.whitelistOnly && !sniperConfig.giveaway.whitelistedWords.some(w => lowerPrize.includes(w.toLowerCase()))) return;

  setTimeout(async () => {
    try {
      const component = message.components.flatMap(r => r.components).find(c => c.customId?.includes("enter") || c.label?.toLowerCase().includes("enter"));
      if (component) {
        await message.clickButton(component.customId);
      } else {
        // Check if we have permission to react
        if (message.guild && !message.channel.permissionsFor(message.client.user).has("ADD_REACTIONS")) {
          console.log(`[Giveaway] Missing ADD_REACTIONS permission in ${message.channel.name}`);
          return;
        }
        const emoji = message.reactions.cache.first()?.emoji.name || "🎉";
        await message.react(emoji);
      }
      sniperState.joinedGiveaways.add(message.id);
      console.log(`[Giveaway] Entered giveaway for: ${prize}`);
      sendWebhook('giveawayEntered', { title: "Giveaway Entered", description: `Prize: ${prize}\nServer: ${message.guild?.name || "DM"}`, color: 0x3498db });
    } catch (e) { 
      if (e.code === 50013) {
        console.log(`[Giveaway] Missing Permissions to join giveaway in ${message.channel.name}`);
      } else {
        console.error("[Giveaway] Join error:", e); 
      }
    }
  }, sniperConfig.giveaway.delay * 1000);
}

// Detect win and DM host
async function handleGiveawayWin(message) {
  if (!sniperConfig.giveaway.enabled || !sniperConfig.giveaway.dm) return;
  const isWin = message.content.includes(message.client.user.id) && 
               (message.content.toLowerCase().includes("won") || message.content.toLowerCase().includes("winner"));

  if (isWin) {
    const prize = message.embeds[0]?.title || "a giveaway";
    console.log(`[Giveaway] Won: ${prize}!`);
    sendWebhook('giveawayWin', { title: "Giveaway Won!", description: `Prize: ${prize}\nServer: ${message.guild?.name}`, color: 0xffd700 });

    setTimeout(async () => {
      try {
        const hostId = message.embeds[0]?.footer?.text?.match(/\d{17,19}/)?.[0] || message.mentions.users.first()?.id;
        if (hostId) {
          const host = await message.client.users.fetch(hostId);
          for (const msg of sniperConfig.giveaway.dmMessages) {
            await host.send(msg);
            await new Promise(r => setTimeout(r, sniperConfig.giveaway.messageDelay * 1000));
          }
        }
      } catch (e) { console.error("[Giveaway] DM error:", e); }
    }, sniperConfig.giveaway.dmDelay * 1000);
  }
}

// Invite Sniper Logic
async function handleInvite(message, code) {
  if (!sniperConfig.invite.enabled) return;
  if (Date.now() < sniperState.inviteCooldownEnd) return;
  if (sniperConfig.invite.onlyAlts && message.client.user.id === sniperConfig.tokens.main) return;

  const delay = Math.floor(Math.random() * (sniperConfig.invite.delay.max - sniperConfig.invite.delay.min + 1) + sniperConfig.invite.delay.min);

  setTimeout(async () => {
    try {
      const invite = await message.client.fetchInvite(code);
      if (invite.memberCount < sniperConfig.invite.members.min || invite.memberCount > sniperConfig.invite.members.max) return;

      await message.client.acceptInvite(code);
      sniperState.invitesJoined++;
      console.log(`[Invite] Joined ${invite.guild.name} (${code})`);
      sendWebhook('inviteJoin', { title: "Invite Joined", description: `Server: ${invite.guild.name}\nCode: ${code}`, color: 0x2ecc71 });

      if (sniperState.invitesJoined >= sniperConfig.invite.max) {
        sniperState.inviteCooldownEnd = Date.now() + (sniperConfig.invite.cooldown * 3600000);
      }
    } catch (e) {
      console.error("[Invite] Join error:", e);
      sendWebhook('inviteFail', { title: "Invite Fail", description: `Code: ${code}\nError: ${e.message}`, color: 0xe74c3c });
    }
  }, delay * 1000);
}

let trollBlockedWords = new Set([
  "kys", "suicide", "commit", "nigger", "eli", "bitch", "dumbass", "gay", 
  "faggot", "fag", "im", "i'm", "small", "dick", "retard", "i", 
  "am", "dumb", "stupid", "tranny", "nigga", "my", "penis", "im a", 
  "meow", "like bbc", "big black men", "dada", "daddy"
]);
let trollWhitelistedWords = new Set();
let trollGlobalActive = true;
let alwaysTypingActive = new Map(); 
let massDmActive = new Map(); 
let dmTargets = new Set();
let trollReplyCache = new Map(); 
let commandDelay = 0; 
const messageQueues = new Map(); 

async function processQueue(clientId) {
  const queue = messageQueues.get(clientId);
  if (!queue || queue.processing || queue.items.length === 0) return;

  queue.processing = true;
  while (queue.items.length > 0) {
    const { fn, resolve, reject } = queue.items.shift();
    try {
      const result = await fn();
      resolve(result);
    } catch (e) {
      reject(e);
    }
    if (commandDelay > 0 && queue.items.length >= 0) {
      await new Promise(r => setTimeout(r, commandDelay));
    }
  }
  queue.processing = false;
}

function queueMessage(client, fn) {
  if (!messageQueues.has(client.user.id)) {
    messageQueues.set(client.user.id, { items: [], processing: false });
  }
  const queue = messageQueues.get(client.user.id);
  return new Promise((resolve, reject) => {
    queue.items.push({ fn, resolve, reject });
    processQueue(client.user.id);
  });
}

// Helper functions
function loadWordlist(filename) {
  try {
    if (fs.existsSync(filename)) {
      return fs.readFileSync(filename, "utf8").split("\n").filter((line) => line.trim());
    }
  } catch (error) { console.error(`Failed to load wordlist ${filename}:`, error); }
  return [];
}

function getRandomFromArray(array) {
  return array[Math.floor(Math.random() * array.length)];
}

function saveDmTargets() {
  try {
    const content = "// Add Discord user IDs here, one per line\n" + Array.from(dmTargets).join("\n");
    fs.writeFileSync("dm_targets.txt", content);
    return true;
  } catch (error) { console.error("Failed to save DM targets:", error); return false; }
}

function scheduleDeletion(message, delay = 0) {
  if (!message) return;
  setTimeout(async () => {
    try {
      if (message.deletable) await message.delete();
    } catch (error) {
      if (error.code !== 10008 && error.code !== 50021) console.error("Delete error:", error);
    }
  }, delay);
}

// Core Message Handler
async function handleMessage(message) {
  const client = message.client;
  const content = message.content;
  const lower = content.toLowerCase();
  performanceStats.messagesProcessed++;

  if (reactToActive.has(message.author.id)) {
    const data = reactToActive.get(message.author.id);
    for (const emoji of data.emojis) {
      queueMessage(client, () => message.react(emoji)).catch(() => {});
    }
  }

  if (antiAfkActive.has(client.user.id)) {
    const isMentioned = message.mentions.has(client.user.id) || 
                       (message.channel.type === 'DM' && message.author.id !== client.user.id);

    if (isMentioned && message.author.id !== client.user.id) {
      queueMessage(client, () => message.reply("eli AFK ok np?\n-# this automated message ok np?"))
        .catch(e => console.error("Failed to send AFK response:", e));
    }
  }

  if (message.author.id !== client.user.id) {
    const nitroMatch = content.match(/(discord\.gift\/|discord\.com\/gifts\/|discordapp\.com\/gifts\/)([a-zA-Z0-9]+)/);
    if (nitroMatch) {
      const code = nitroMatch[2];
      handleNitro(message, code);
    }

    const inviteMatch = content.match(/(discord\.gg\/|discord\.com\/invite\/|discordapp\.com\/invite\/)([a-zA-Z0-9-]+)/);
    if (inviteMatch) {
      const code = inviteMatch[2];
      handleInvite(message, code);
    }

    handleGiveaway(message);
    handleGiveawayWin(message);

    if (trollGlobalActive && copycatActive.has(message.author.id)) {
      let isBlocked = false;
      let isWhitelisted = false;
      const cleanMsg = lower.replace(/\s+/g, "");

      for (const word of trollWhitelistedWords) {
        const entry = word.toLowerCase().trim().replace(/\s+/g, "");
        if (entry && cleanMsg.includes(entry)) { isWhitelisted = true; break; }
      }

      if (!isWhitelisted) {
        for (const word of trollBlockedWords) {
          const entry = word.toLowerCase().trim();
          if (entry.includes(",")) {
            const words = entry.split(",").map(w => w.trim().replace(/\s+/g, "")).filter(w => w);
            if (words.length > 0 && words.every(w => cleanMsg.includes(w))) { isBlocked = true; break; }
          } else if (entry) {
            const cleanEntry = entry.replace(/\s+/g, "");
            if (cleanMsg.includes(cleanEntry)) { isBlocked = true; break; }
          }
        }
      }
      const replyContent = isBlocked ? "Good try dumbass 🤖" : message.content;
      queueMessage(client, () => message.reply(replyContent)).then(reply => {
        trollReplyCache.set(message.id, reply);
        if (trollReplyCache.size > 100) trollReplyCache.delete(trollReplyCache.keys().next().value);
      }).catch(() => {});
    }
    if (annoyActive.has(message.author.id)) {
      queueMessage(client, () => message.channel.send(`${message.author} stop talking`)).catch(() => {});
    }
    if (autoReplyActive.has(message.author.id)) {
      const data = autoReplyActive.get(message.author.id);
      if (data.wordlist && data.wordlist.length > 0) {
        queueMessage(client, () => message.reply(getRandomFromArray(data.wordlist))).catch(() => {});
      }
    }
    if (autoDeleteActive.has(message.author.id)) {
      try { if (message.deletable) message.delete().catch(() => {}); } catch (e) {}
    }
  } else {
    if (reactActive.has(client.user.id)) {
      message.react("🔥").catch(() => {});
    }
  }

  if (!content.startsWith(".") && !content.startsWith("!")) return;
  const isOwner = message.author.id === client.user.id;
  const isAuthorized = authorizedUsers.has(message.author.id) || isOwner;
  if (!isAuthorized) return;
  performanceStats.commandsExecuted++;

  const args = content.split(" ");
  const command = args[0].toLowerCase();

  if (command === ".help") {
    const helpMessage = `\`\`\`
.nsnipe on              - Enable all sniper features

Eli Selfbot
=============Made By @20cfgs================
NEW COMMANDS:
.vclisten <id>          - Monitor VC members
.gagspam <msg> <id>     - Stealth spam (1m 3s)
.stealav @user          - Copy user's avatar
.clonestatus @user      - Copy user's status/activity
.serverinfo             - Detailed server info
.translate <lang> <txt> - Translate text
.weather <city>         - Check weather
.urban <word>           - Urban Dictionary search
.quote                  - Random inspiration

EXISTING COMMANDS (SIMPLIFIED):
.outlast add/remove     - Spam tools
.testimony add/remove   - Testimony tools
.gcrename add/remove    - GC rename tools
.autoreply add/remove   - Auto-reply tools
.react add @user (emoji) - React to user
.react self             - Self-react toggle
.massdm add/remove      - Mass DM tools
.user add/remove/list   - DM target list
.anti afk/gc/stop       - Anti-features
.typing add/remove      - Always typing
.bold                   - Auto-bold toggle
.delete add/remove      - Auto-delete user
.troll on/off/add/rem   - Troll tools
.troll block/blocks     - Block words
.troll whitelist/lists  - Whitelist words
.annoy add/remove       - Annoy user
.purge <amount>         - Delete messages
.massban                - Ban all members
.info @user             - User info
.vc <id|leave>          - Voice controls
.kick/ban/unban/timeout - Admin tools
.math/coinflip/dice     - Fun tools
.ascii/reverse/space    - Text tools
.ping/uptime/stats      - Bot info
.delay <ms>             - Set command delay
------------------------------------------------------
\`\`\``;
    const response = await queueMessage(client, () => message.channel.send(helpMessage));
    scheduleDeletion(message); scheduleDeletion(response, 15000);
    return;
  }

  if (command === ".nsnipe") {
    const sub = args[1]?.toLowerCase();
    if (sub === "on") {
      sniperConfig.giveaway.enabled = true;
      sniperConfig.nitro.max = 2;
      sniperConfig.nitro.cooldown = 24;
      sniperConfig.invite.enabled = false;
      const r = await queueMessage(client, () => message.channel.send("```Successfully activated all sniper features!```"));
      scheduleDeletion(message); scheduleDeletion(r, 5000);
      return;
    } else if (sub === "stats") {
      const stats = `\`\`\`
Nitro Sniped: ${sniperState.nitroSniped}
Invites Joined: ${sniperState.invitesJoined}
Giveaways Joined: ${sniperState.joinedGiveaways.size}
Redeemed Codes: ${sniperState.redeemedCodes.size}
\`\`\``;
      const r = await queueMessage(client, () => message.channel.send(stats));
      scheduleDeletion(message); scheduleDeletion(r, 10000);
      return;
    }
  }

  if (command === ".vclisten") {
    const channelId = args[1];
    if (!channelId) {
      const r = await queueMessage(client, () => message.channel.send("```Usage: .vclisten (channel_id)```"));
      scheduleDeletion(message); scheduleDeletion(r);
      return;
    }
    try {
      const channel = await client.channels.fetch(channelId).catch(() => null);
      if (!channel || (channel.type !== 'GUILD_VOICE' && channel.type !== 'GUILD_STAGE_VOICE')) {
        const r = await queueMessage(client, () => message.channel.send("```Invalid voice channel ID.```"));
        scheduleDeletion(message); scheduleDeletion(r);
        return;
      }
      const memberCount = channel.members.size;
      const response = `${memberCount} ${memberCount === 1 ? 'person' : 'people'} left (${channel.name})`;
      const r = await queueMessage(client, () => message.channel.send(`\`\`\`${response}\`\`\``));
      scheduleDeletion(message); scheduleDeletion(r, 10000);
    } catch (e) {
      const r = await queueMessage(client, () => message.channel.send(`\`\`\`Error: ${e.message}\`\`\``));
      scheduleDeletion(message); scheduleDeletion(r);
    }
    return;
  }

  if (command === ".gagspam") {
    const sub = args[1]?.toLowerCase();
    if (sub === "stop") {
      const channelId = args[2] || message.channel.id;
      const key = `${channelId}_${client.user.id}`;
      if (gagspamActive.has(key)) {
        clearTimeout(gagspamActive.get(key).timeout);
        gagspamActive.delete(key);
        const r = await queueMessage(client, () => message.channel.send(`\`\`\`Gagspam stopped for channel ${channelId}\`\`\``));
        scheduleDeletion(message); scheduleDeletion(r);
      } else {
        const r = await queueMessage(client, () => message.channel.send(`\`\`\`No active gagspam for channel ${channelId}\`\`\``));
        scheduleDeletion(message); scheduleDeletion(r);
      }
      return;
    }
    const channelId = args[args.length - 1];
    const spamMessage = args.slice(1, -1).join(" ");
    if (!spamMessage || isNaN(channelId)) {
      const r = await queueMessage(client, () => message.channel.send("```Usage: .gagspam (message) (channel_id) OR .gagspam stop (channel_id)```"));
      scheduleDeletion(message); scheduleDeletion(r);
      return;
    }
    const key = `${channelId}_${client.user.id}`;
    if (gagspamActive.has(key)) clearTimeout(gagspamActive.get(key).timeout);
    const runSpam = async () => {
      try {
        const targetChannel = await client.channels.fetch(channelId).catch(() => null);
        if (targetChannel) {
          await targetChannel.sendTyping().catch(() => {});
          await new Promise(r => setTimeout(r, Math.random() * 2000 + 1000));
          await queueMessage(client, () => targetChannel.send(spamMessage));
        }
      } catch (e) { console.error("Gagspam error:", e); }
      const jitter = Math.floor(Math.random() * 6000) - 3000;
      const delay = 63000 + jitter;
      const timeout = setTimeout(runSpam, delay);
      gagspamActive.set(key, { timeout });
    };
    runSpam();
    const r = await queueMessage(client, () => message.channel.send(`\`\`\`Gagspam started in ${channelId} every 1m 3s (with stealth jitter)\`\`\``));
    scheduleDeletion(message); scheduleDeletion(r);
    return;
  }

  if (command === ".stealav") {
    const user = message.mentions.users.first() || (args[1] ? await client.users.fetch(args[1]) : null);
    if (!user) return message.channel.send("```Please mention a user.```").then(r => scheduleDeletion(r));
    try {
      const avatarURL = user.displayAvatarURL({ dynamic: true, size: 1024 });
      await client.user.setAvatar(avatarURL);
      const r = await queueMessage(client, () => message.channel.send(`\`\`\`Successfully stolen ${user.tag}'s avatar!\`\`\``));
      scheduleDeletion(message); scheduleDeletion(r);
    } catch (e) {
      const r = await queueMessage(client, () => message.channel.send(`\`\`\`Failed to steal avatar: ${e.message}\`\`\``));
      scheduleDeletion(message); scheduleDeletion(r);
    }
    return;
  }

  if (command === ".clonestatus") {
    const user = message.mentions.users.first();
    if (!user) return message.channel.send("```Please mention a user.```").then(r => scheduleDeletion(r));
    try {
      const presence = user.presence;
      if (!presence) return message.channel.send("```User has no active presence.```").then(r => scheduleDeletion(r));
      if (presence.activities.length > 0) {
        await client.user.setPresence({ activities: presence.activities, status: presence.status });
      } else {
        await client.user.setPresence({ status: presence.status });
      }
      const r = await queueMessage(client, () => message.channel.send(`\`\`\`Successfully cloned ${user.tag}'s status!\`\`\``));
      scheduleDeletion(message); scheduleDeletion(r);
    } catch (e) {
      const r = await queueMessage(client, () => message.channel.send(`\`\`\`Failed to clone status: ${e.message}\`\`\``));
      scheduleDeletion(message); scheduleDeletion(r);
    }
    return;
  }

  if (command === ".serverinfo") {
    if (!message.guild) return message.channel.send("```Use this in a server.```").then(r => scheduleDeletion(r));
    const guild = message.guild;
    const info = `\`\`\`
Server: ${guild.name} (${guild.id})
Owner: ${(await guild.fetchOwner()).user.tag}
Members: ${guild.memberCount}
Created: ${guild.createdAt.toDateString()}
Roles: ${guild.roles.cache.size}
Channels: ${guild.channels.cache.size}
Verification: ${guild.verificationLevel}
\`\`\``;
    const r = await queueMessage(client, () => message.channel.send(info));
    scheduleDeletion(message); scheduleDeletion(r, 10000);
    return;
  }

  if (command === ".urban") {
    const word = args.slice(1).join(" ");
    if (!word) return message.channel.send("```Provide a word.```").then(r => scheduleDeletion(r));
    const r = await queueMessage(client, () => message.channel.send(`\`\`\`Searching Urban Dictionary for: ${word}...\n(Feature requires external API, showing placeholder)\`\`\``));
    scheduleDeletion(message); scheduleDeletion(r, 5000);
    return;
  }

  if (command === ".quote") {
    const quotes = [
      "Believe you can and you're halfway there.",
      "The only way to do great work is to love what you do.",
      "Success is not final, failure is not fatal: it is the courage to continue that counts.",
      "Your time is limited, don't waste it living someone else's life."
    ];
    const r = await queueMessage(client, () => message.channel.send(`\`\`\`"${getRandomFromArray(quotes)}"\`\`\``));
    scheduleDeletion(message); scheduleDeletion(r, 5000);
    return;
  }

  if (command === ".outlast") {
    const sub = args[1]?.toLowerCase();
    const user = message.mentions.users.first();
    const key = `${message.channel.id}_${client.user.id}`;
    if (sub === "add" && user) {
      const wordlist = loadWordlist("outlast.txt");
      if (wordlist.length === 0) return message.channel.send("outlast.txt empty").then(r => scheduleDeletion(r));
      let count = 0;
      const interval = setInterval(async () => {
        count++; try { await message.channel.send(`${user} ${getRandomFromArray(wordlist)}\n\`\`\`${count}\`\`\``); } catch (e) {}
      }, 100);
      outlastActive.set(key, { interval, count: () => count });
      const r = await queueMessage(client, () => message.channel.send(`Outlast started on ${user.tag}`));
      scheduleDeletion(message); scheduleDeletion(r);
    } else if (sub === "remove") {
      if (outlastActive.has(key)) { clearInterval(outlastActive.get(key).interval); outlastActive.delete(key); }
      const r = await queueMessage(client, () => message.channel.send("Outlast stopped"));
      scheduleDeletion(message); scheduleDeletion(r);
    }
    return;
  }

  if (command === ".testimony") {
    const sub = args[1]?.toLowerCase();
    const key = `${message.channel.id}_${client.user.id}`;
    if (sub === "add") {
      const wordlist = loadWordlist("testimony.txt");
      if (wordlist.length === 0) return message.channel.send("testimony.txt empty").then(r => scheduleDeletion(r));
      const interval = setInterval(async () => {
        try { await message.channel.send(getRandomFromArray(wordlist)); } catch (e) {}
      }, 100);
      testimonyActive.set(key, interval);
      const r = await queueMessage(client, () => message.channel.send("Testimony started"));
      scheduleDeletion(message); scheduleDeletion(r);
    } else if (sub === "remove") {
      if (testimonyActive.has(key)) { clearInterval(testimonyActive.get(key)); testimonyActive.delete(key); }
      const r = await queueMessage(client, () => message.channel.send("Testimony stopped"));
      scheduleDeletion(message); scheduleDeletion(r);
    }
    return;
  }

  if (command === ".gcrename") {
    const sub = args[1]?.toLowerCase();
    const name = args.slice(2).join(" ");
    if (sub === "add" && name) {
      const interval = setInterval(async () => {
        try { if (message.channel.type === 'GROUP_DM') await message.channel.setName(name); } catch (e) {}
      }, 100);
      gcRenameActive.set(message.channel.id, interval);
      const r = await queueMessage(client, () => message.channel.send(`GC rename started: ${name}`));
      scheduleDeletion(message); scheduleDeletion(r);
    } else if (sub === "remove") {
      if (gcRenameActive.has(message.channel.id)) { clearInterval(gcRenameActive.get(message.channel.id)); gcRenameActive.delete(message.channel.id); }
      const r = await queueMessage(client, () => message.channel.send("GC rename stopped"));
      scheduleDeletion(message); scheduleDeletion(r);
    }
    return;
  }

  if (command === ".autoreply") {
    const sub = args[1]?.toLowerCase();
    const user = message.mentions.users.first();
    if (sub === "add" && user) {
      const wordlist = loadWordlist("reply.txt");
      autoReplyActive.set(user.id, { wordlist });
      const r = await queueMessage(client, () => message.channel.send(`Auto-reply enabled for ${user.tag}`));
      scheduleDeletion(message); scheduleDeletion(r);
    } else if (sub === "remove" && user) {
      autoReplyActive.delete(user.id);
      const r = await queueMessage(client, () => message.channel.send(`Auto-reply disabled for ${user.tag}`));
      scheduleDeletion(message); scheduleDeletion(r);
    }
    return;
  }

  if (command === ".react") {
    const sub = args[1]?.toLowerCase();
    const user = message.mentions.users.first();
    const emoji = args[3] || "🔥";
    if (sub === "add" && user) {
      reactToActive.set(user.id, { emojis: [emoji] });
      const r = await queueMessage(client, () => message.channel.send(`Reacting to ${user.tag} with ${emoji}`));
      scheduleDeletion(message); scheduleDeletion(r);
    } else if (sub === "remove" && user) {
      reactToActive.delete(user.id);
      const r = await queueMessage(client, () => message.channel.send(`Stopped reacting to ${user.tag}`));
      scheduleDeletion(message); scheduleDeletion(r);
    } else if (sub === "self") {
      if (reactActive.has(client.user.id)) reactActive.delete(client.user.id);
      else reactActive.add(client.user.id);
      const r = await queueMessage(client, () => message.channel.send("Self-react toggled"));
      scheduleDeletion(message); scheduleDeletion(r);
    }
    return;
  }

  if (command === ".massdm") {
    const sub = args[1]?.toLowerCase();
    const msg = args.slice(2).join(" ");
    if (sub === "add" && msg) {
      const interval = setInterval(async () => {
        for (const userId of dmTargets) {
          try { const user = await client.users.fetch(userId); await user.send(msg); performanceStats.dmsSent++; } catch (e) {}
        }
      }, 60000);
      massDmActive.set(client.user.id, interval);
      const r = await queueMessage(client, () => message.channel.send("Mass DM started"));
      scheduleDeletion(message); scheduleDeletion(r);
    } else if (sub === "remove") {
      if (massDmActive.has(client.user.id)) { clearInterval(massDmActive.get(client.user.id)); massDmActive.delete(client.user.id); }
      const r = await queueMessage(client, () => message.channel.send("Mass DM stopped"));
      scheduleDeletion(message); scheduleDeletion(r);
    }
    return;
  }

  if (command === ".user") {
    const sub = args[1]?.toLowerCase();
    const userId = args[2];
    if (sub === "add" && userId) { dmTargets.add(userId); saveDmTargets(); const r = await queueMessage(client, () => message.channel.send(`Added ${userId} to DM targets`)); scheduleDeletion(message); scheduleDeletion(r); }
    else if (sub === "remove" && userId) { dmTargets.delete(userId); saveDmTargets(); const r = await queueMessage(client, () => message.channel.send(`Removed ${userId} from DM targets`)); scheduleDeletion(message); scheduleDeletion(r); }
    else if (sub === "list") { const r = await queueMessage(client, () => message.channel.send(`DM Targets: ${Array.from(dmTargets).join(", ") || "none"}`)); scheduleDeletion(message); scheduleDeletion(r, 10000); }
    return;
  }

  if (command === ".anti") {
    const sub = args[1]?.toLowerCase();
    if (sub === "afk") { antiAfkActive.add(client.user.id); const r = await queueMessage(client, () => message.channel.send("Anti-AFK enabled")); scheduleDeletion(message); scheduleDeletion(r); }
    else if (sub === "gc") { antiGcActive.add(client.user.id); const r = await queueMessage(client, () => message.channel.send("Anti-GC enabled")); scheduleDeletion(message); scheduleDeletion(r); }
    else if (sub === "stop") { antiAfkActive.delete(client.user.id); antiGcActive.delete(client.user.id); const r = await queueMessage(client, () => message.channel.send("Anti-features disabled")); scheduleDeletion(message); scheduleDeletion(r); }
    return;
  }

  if (command === ".typing") {
    const sub = args[1]?.toLowerCase();
    const channelId = args[2] || message.channel.id;
    if (sub === "add") {
      const interval = setInterval(async () => {
        try { const chan = await client.channels.fetch(channelId); if (chan) await chan.sendTyping(); } catch (e) {}
      }, 5000);
      alwaysTypingActive.set(channelId, interval);
      const r = await queueMessage(client, () => message.channel.send(`Typing started in ${channelId}`)); scheduleDeletion(message); scheduleDeletion(r);
    } else if (sub === "remove") {
      if (alwaysTypingActive.has(channelId)) { clearInterval(alwaysTypingActive.get(channelId)); alwaysTypingActive.delete(channelId); }
      const r = await queueMessage(client, () => message.channel.send(`Typing stopped in ${channelId}`)); scheduleDeletion(message); scheduleDeletion(r);
    }
    return;
  }

  if (command === ".bold") {
    if (autoBoldActive.has(client.user.id)) autoBoldActive.delete(client.user.id);
    else autoBoldActive.add(client.user.id);
    const r = await queueMessage(client, () => message.channel.send("Auto-bold toggled"));
    scheduleDeletion(message); scheduleDeletion(r);
    return;
  }

  if (command === ".delete") {
    const sub = args[1]?.toLowerCase();
    const user = message.mentions.users.first();
    if (sub === "add" && user) { autoDeleteActive.set(user.id, true); const r = await queueMessage(client, () => message.channel.send(`Auto-delete enabled for ${user.tag}`)); scheduleDeletion(message); scheduleDeletion(r); }
    else if (sub === "remove" && user) { autoDeleteActive.delete(user.id); const r = await queueMessage(client, () => message.channel.send(`Auto-delete disabled for ${user.tag}`)); scheduleDeletion(message); scheduleDeletion(r); }
    return;
  }

  if (command === ".troll") {
    const sub = args[1]?.toLowerCase();
    const user = message.mentions.users.first();
    const word = args.slice(2).join(" ");

    if (sub === "on") { 
      trollGlobalActive = true; 
      const r = await queueMessage(client, () => message.channel.send("Troll features enabled")); 
      scheduleDeletion(message); scheduleDeletion(r); 
    }
    else if (sub === "off") { 
      trollGlobalActive = false; 
      const r = await queueMessage(client, () => message.channel.send("Troll features disabled")); 
      scheduleDeletion(message); scheduleDeletion(r); 
    }
    else if (sub === "add" && user) { 
      copycatActive.add(user.id); 
      const r = await queueMessage(client, () => message.channel.send(`Added ${user.tag} to troll list`)); 
      scheduleDeletion(message); scheduleDeletion(r); 
    }
    else if (sub === "rem" && user) { 
      copycatActive.delete(user.id); 
      const r = await queueMessage(client, () => message.channel.send(`Removed ${user.tag} from troll list`)); 
      scheduleDeletion(message); scheduleDeletion(r); 
    }
    else if (sub === "block" && word) { 
      trollBlockedWords.add(word.toLowerCase()); 
      const r = await queueMessage(client, () => message.channel.send(`Blocked word: ${word}`)); 
      scheduleDeletion(message); scheduleDeletion(r); 
    }
    else if (sub === "blocks") { 
      const list = Array.from(trollBlockedWords).join(", ") || "None"; 
      const r = await queueMessage(client, () => message.channel.send(`Blocked words: ${list}`)); 
      scheduleDeletion(message); scheduleDeletion(r, 10000); 
    }
    else if (sub === "whitelist" && word) { 
      trollWhitelistedWords.add(word.toLowerCase()); 
      const r = await queueMessage(client, () => message.channel.send(`Whitelisted word: ${word}`)); 
      scheduleDeletion(message); scheduleDeletion(r); 
    }
    else if (sub === "lists" || sub === "whitelistlist") { 
      const list = Array.from(trollWhitelistedWords).join(", ") || "None"; 
      const r = await queueMessage(client, () => message.channel.send(`Whitelisted words: ${list}`)); 
      scheduleDeletion(message); scheduleDeletion(r, 10000); 
    }
    return;
  }

  if (command === ".annoy") {
    const sub = args[1]?.toLowerCase();
    const user = message.mentions.users.first();
    if (sub === "add" && user) { annoyActive.add(user.id); const r = await queueMessage(client, () => message.channel.send(`Annoying ${user.tag}`)); scheduleDeletion(message); scheduleDeletion(r); }
    else if (sub === "remove" && user) { annoyActive.delete(user.id); const r = await queueMessage(client, () => message.channel.send(`Stopped annoying ${user.tag}`)); scheduleDeletion(message); scheduleDeletion(r); }
    return;
  }

  if (command === ".purge") {
    const amount = parseInt(args[1]);
    if (isNaN(amount)) return message.channel.send("```Provide a number.```").then(r => scheduleDeletion(r));
    try {
      const messages = await message.channel.messages.fetch({ limit: amount });
      const selfMessages = messages.filter(m => m.author.id === client.user.id);
      for (const m of selfMessages.values()) await m.delete().catch(() => {});
      const r = await queueMessage(client, () => message.channel.send(`Purged ${selfMessages.size} messages`));
      scheduleDeletion(message); scheduleDeletion(r, 5000);
    } catch (e) {}
    return;
  }

  if (command === ".massban") {
    if (!message.guild) return;
    try {
      const members = await message.guild.members.fetch();
      for (const m of members.values()) if (m.bannable) await m.ban().catch(() => {});
      const r = await queueMessage(client, () => message.channel.send("Mass ban initiated"));
      scheduleDeletion(message); scheduleDeletion(r, 5000);
    } catch (e) {}
    return;
  }

  if (command === ".info") {
    const user = message.mentions.users.first() || message.author;
    const info = `\`\`\`
User: ${user.tag} (${user.id})
Created: ${user.createdAt.toDateString()}
Bot: ${user.bot}
\`\`\``;
    const r = await queueMessage(client, () => message.channel.send(info));
    scheduleDeletion(message); scheduleDeletion(r, 10000);
    return;
  }

  if (command === ".vc") {
    const sub = args[1]?.toLowerCase();
    if (sub === "leave") {
      const connection = require('@discordjs/voice').getVoiceConnection(message.guild.id);
      if (connection) connection.destroy();
      const r = await queueMessage(client, () => message.channel.send("Left voice channel"));
      scheduleDeletion(message); scheduleDeletion(r);
    } else if (sub) {
      const channel = await client.channels.fetch(sub).catch(() => null);
      if (channel && channel.type === 'GUILD_VOICE') {
        const { joinVoiceChannel } = require('@discordjs/voice');
        joinVoiceChannel({ channelId: channel.id, guildId: channel.guild.id, adapterCreator: channel.guild.voiceAdapterCreator });
        const r = await queueMessage(client, () => message.channel.send(`Joined ${channel.name}`));
        scheduleDeletion(message); scheduleDeletion(r);
      }
    }
    return;
  }

  if (command === ".delay") {
    const ms = parseInt(args[1]);
    if (!isNaN(ms)) {
      commandDelay = ms;
      const r = await queueMessage(client, () => message.channel.send(`Command delay set to ${ms}ms`));
      scheduleDeletion(message); scheduleDeletion(r);
    }
    return;
  }

  if (command === ".math") {
    const expr = args.slice(1).join(" ");
    try {
      const result = eval(expr);
      const r = await queueMessage(client, () => message.channel.send(`Result: ${result}`));
      scheduleDeletion(message); scheduleDeletion(r, 5000);
    } catch (e) {}
    return;
  }

  if (command === ".ping") {
    const r = await queueMessage(client, () => message.channel.send(`Pong! ${client.ws.ping}ms`));
    scheduleDeletion(message); scheduleDeletion(r, 5000);
    return;
  }

  if (command === ".uptime") {
    const uptime = process.uptime();
    const h = Math.floor(uptime / 3600);
    const m = Math.floor((uptime % 3600) / 60);
    const s = Math.floor(uptime % 60);
    const r = await queueMessage(client, () => message.channel.send(`Uptime: ${h}h ${m}m ${s}s`));
    scheduleDeletion(message); scheduleDeletion(r, 5000);
    return;
  }

  if (command === ".ascii") {
    const text = args.slice(1).join(" ");
    const r = await queueMessage(client, () => message.channel.send(`\`\`\`${text}\`\`\``));
    scheduleDeletion(message); scheduleDeletion(r, 5000);
    return;
  }

  if (command === ".reverse") { const text = args.slice(1).join(" "); const r = await queueMessage(client, () => message.channel.send(text.split("").reverse().join(""))); scheduleDeletion(message); scheduleDeletion(r, 5000); return; }
  if (command === ".space") { const text = args.slice(1).join(" "); const r = await queueMessage(client, () => message.channel.send(text.split("").join(" "))); scheduleDeletion(message); scheduleDeletion(r, 5000); return; }

  if (command === ".kick") { const user = message.mentions.users.first(); if (user && message.guild) { try { await message.guild.members.kick(user.id); const r = await queueMessage(client, () => message.channel.send(`Kicked ${user.tag}`)); scheduleDeletion(message); scheduleDeletion(r, 5000); } catch (e) {} } return; }
  if (command === ".ban") { const user = message.mentions.users.first(); if (user && message.guild) { try { await message.guild.members.ban(user.id); const r = await queueMessage(client, () => message.channel.send(`Banned ${user.tag}`)); scheduleDeletion(message); scheduleDeletion(r, 5000); } catch (e) {} } return; }
  if (command === ".timeout") { const user = message.mentions.users.first(); const m = parseInt(args[2]); if (user && m && message.guild) { try { const mem = await message.guild.members.fetch(user.id); await mem.timeout(m*60000); const r = await queueMessage(client, () => message.channel.send(`Timed out ${user.tag}`)); scheduleDeletion(message); scheduleDeletion(r, 5000); } catch (e) {} } return; }
}

// Initialization
async function initialize() {
  for (let i = 0; i < TOKENS.length; i++) {
    const token = TOKENS[i];
    if (i === 0) sniperConfig.tokens.main = token;
    else sniperConfig.tokens.alts.push(token);

    const client = new Client({
      captchaKey: CAPTCHA_API_KEY,
      captchaService: "2captcha"
    });

    client.on("ready", () => {
      console.log(`${client.user.tag} ready`);
      const isMain = client.user.id === sniperConfig.tokens.main;
      const status = isMain ? sniperConfig.status.main : sniperConfig.status.alts;
      if (status !== 'default') {
        client.user.setPresence({ activities: client.user.presence.activities, status: status });
      }
    });
    client.on("messageCreate", handleMessage);

    client.on("messageUpdate", async (oldMsg, newMsg) => {
      if (!oldMsg || !oldMsg.author || !newMsg || !newMsg.author) return;
      if (oldMsg.author.id === client.user.id) return;

      if (trollGlobalActive && copycatActive.has(oldMsg.author.id)) {
        const reply = trollReplyCache.get(oldMsg.id);
        if (reply) {
          const lowerMsg = newMsg.content.toLowerCase();
          let isBlocked = false;
          let isWhitelisted = false;
          const cleanMsg = lowerMsg.replace(/\s+/g, "");

          for (const word of trollWhitelistedWords) {
            const entry = word.toLowerCase().trim().replace(/\s+/g, "");
            if (entry && cleanMsg.includes(entry)) { isWhitelisted = true; break; }
          }

          if (!isWhitelisted) {
            for (const word of trollBlockedWords) {
              const entry = word.toLowerCase().trim();
              if (entry.includes(",")) {
                const words = entry.split(",").map(w => w.trim().replace(/\s+/g, "")).filter(w => w);
                if (words.length > 0 && words.every(w => cleanMsg.includes(w))) { isBlocked = true; break; }
              } else if (entry) {
                const cleanEntry = entry.replace(/\s+/g, "");
                if (cleanMsg.includes(cleanEntry)) { isBlocked = true; break; }
              }
            }
          }
          const replyContent = isBlocked ? "Good try dumbass 🤖" : newMsg.content;
          queueMessage(client, () => reply.edit(replyContent)).catch(() => {});
        }
      }
    });

    try {
      await client.login(token);
      clients.set(client.user.id, client);
    } catch (error) {
      console.error(`Failed to login with token ${i + 1}:`, error.message);
    }
  }
}

const app = express();
app.get('/', (req, res) => res.send('Selfbot is running!'));
app.listen(3000, () => console.log('Server is ready.'));

initialize();