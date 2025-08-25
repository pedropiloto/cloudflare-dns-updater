import fs from "fs";
import axios from "axios";
import cron from "node-cron";

const CONFIG_FILE = "./config.json";
let currentIP = null;

// Get public IP
async function getPublicIP() {
  try {
    const res = await axios.get("https://api.ipify.org?format=json");
    return res.data.ip;
  } catch (err) {
    console.error("Error fetching public IP:", err.message);
    return null;
  }
}

// Update DNS record in Cloudflare
async function updateDNS(zoneId, recordName, recordType, ip, token) {
  try {
    // Get record ID first
    const recordsRes = await axios.get(
      `https://api.cloudflare.com/client/v4/zones/${zoneId}/dns_records?name=${recordName}&type=${recordType}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );

    if (!recordsRes.data.result.length) {
      console.log(`DNS record not found: ${recordName}`);
      return;
    }

    const recordId = recordsRes.data.result[0].id;

    // Update DNS record
    const updateRes = await axios.put(
      `https://api.cloudflare.com/client/v4/zones/${zoneId}/dns_records/${recordId}`,
      {
        type: recordType,
        name: recordName,
        content: ip,
        ttl: 1,
        proxied: false
      },
      { headers: { Authorization: `Bearer ${token}` } }
    );

    if (updateRes.data.success) {
      console.log(`Updated ${recordName} to ${ip}`);
    } else {
      console.log(`Failed to update ${recordName}:`, updateRes.data.errors);
    }
  } catch (err) {
    console.error(`Error updating ${recordName}:`, err.message);
  }
}

// Main check
async function checkAndUpdate() {
  const ip = await getPublicIP();
  if (!ip) return;

  if (ip !== currentIP) {
    console.log("IP changed:", ip);
    currentIP = ip;

    const config = JSON.parse(fs.readFileSync(CONFIG_FILE));
    for (const record of config.data) {
      await updateDNS(record.zone_id, record.record_name, record.record_type, ip, config.tokens[record.token]);
    }
  } else {
    console.log("IP unchanged:", ip);
  }
}

// Check every 5 minutes
cron.schedule("*/5 * * * *", () => {
  checkAndUpdate();
});

// Run immediately on start
checkAndUpdate();
