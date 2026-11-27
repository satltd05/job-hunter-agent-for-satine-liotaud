/* Job Hunter Agent — background service worker.
 * Only schedules two daily REMINDERS (09:00 and 17:00). It never scans or
 * opens anything by itself: clicking the notification opens your saved
 * searches, and you still click "Scan" yourself.
 */
/* global chrome, importScripts, JH */
importScripts("common.js");

var REMINDERS = [
  { name: "jh-reminder-morning", hour: 9 },
  { name: "jh-reminder-evening", hour: 17 },
];

function nextAt(hour) {
  var d = new Date();
  d.setHours(hour, 0, 0, 0);
  if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
  return d.getTime();
}

async function scheduleReminders() {
  var s = await JH.getSettings();
  for (var i = 0; i < REMINDERS.length; i++) {
    await chrome.alarms.clear(REMINDERS[i].name);
    if (s.reminders) chrome.alarms.create(REMINDERS[i].name, { when: nextAt(REMINDERS[i].hour), periodInMinutes: 24 * 60 });
  }
}

chrome.runtime.onInstalled.addListener(scheduleReminders);
chrome.runtime.onStartup.addListener(scheduleReminders);

chrome.storage.onChanged.addListener(function (changes) {
  if (changes.reminders) scheduleReminders();
});

chrome.alarms.onAlarm.addListener(function (alarm) {
  if (!/^jh-reminder-/.test(alarm.name)) return;
  chrome.notifications.create("jh-scan-reminder", {
    type: "basic",
    iconUrl: "icons/icon128.png",
    title: "Time to check new job offers",
    message: "Click to open your saved searches, then press Scan on each site.",
    priority: 1,
  });
});

chrome.notifications.onClicked.addListener(function (id) {
  if (id !== "jh-scan-reminder") return;
  chrome.notifications.clear(id);
  JH.openSearches();
});
