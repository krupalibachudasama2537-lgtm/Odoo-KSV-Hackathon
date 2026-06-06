const fs = require('fs');
const html = fs.readFileSync('public/index.html', 'utf8');

// A simple script to find tag balance for main containers
const lines = html.split('\n');
let depth = 0;
let tagsStack = [];

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  // Match tags like <div id="xxx" class="xxx"> or </div> or <section ...> or </section>
  // Let's use regex to find matches
  const regex = /<\/?(div|section|aside|main|header|nav)(?:\s|>)/gi;
  let match;
  while ((match = regex.exec(line)) !== null) {
    const isClosing = match[0].startsWith('</');
    const tagName = match[1].toLowerCase();
    
    if (!isClosing) {
      tagsStack.push({ tag: tagName, line: i + 1, content: line.trim() });
    } else {
      if (tagsStack.length === 0) {
        console.log(`Error: Extra closing tag </${tagName}> at line ${i + 1}`);
      } else {
        const last = tagsStack.pop();
        if (last.tag !== tagName) {
          console.log(`Error: Mismatched tag at line ${i + 1}. Expected </${last.tag}> (opened at line ${last.line}: "${last.content}"), but got </${tagName}>`);
        }
      }
    }
  }
}

console.log('--- Unclosed Tags at EOF ---');
while (tagsStack.length > 0) {
  const t = tagsStack.pop();
  console.log(`Unclosed <${t.tag}> opened at line ${t.line}: "${t.content}"`);
}
