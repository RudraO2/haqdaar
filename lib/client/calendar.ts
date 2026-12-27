import type { CaseFile } from "@/lib/types";

function escapeValue(text: string) {
  return text.replace(/([\\,;])/g, "\\$1").replace(/\r\n?|\n/g, "\\n");
}

// iCalendar lines are limited to 75 octets, including the continuation space.
function fold(line: string) {
  const encoder = new TextEncoder();
  let length = 0,
    result = "";
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (length + bytes > 75) {
      result += "\r\n ";
      length = 1;
    }
    length += bytes;
    result += char;
  }
  return result;
}

export function calendar(file: CaseFile) {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Haqdaar//Claim deadlines//EN",
    "CALSCALE:GREGORIAN",
  ];
  for (const clock of file.clocks) {
    if (clock.status === "met") continue;
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + escapeValue(file.id + "-" + clock.id) + "@haqdaar",
      "DTSTAMP:" + stamp,
      "DTSTART;VALUE=DATE:" + clock.dueAt.slice(0, 10).replaceAll("-", ""),
      "SUMMARY:" + escapeValue("Haqdaar · " + clock.title),
      "DESCRIPTION:" + escapeValue(clock.owner + "\n" + clock.basis),
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR", "");
  const href = URL.createObjectURL(
    new Blob([lines.map(fold).join("\r\n")], { type: "text/calendar;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = href;
  link.download = "haqdaar.ics";
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 30000);
}
