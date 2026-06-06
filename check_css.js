const fs = require('fs');
const content = fs.readFileSync('public/style.css', 'utf8');

let braces = 0;
let lineNum = 1;
let colNum = 1;

for (let i = 0; i < content.length; i++) {
  const char = content[i];
  if (char === '\n') {
    lineNum++;
    colNum = 1;
  } else {
    colNum++;
  }

  if (char === '{') {
    braces++;
  } else if (char === '}') {
    braces--;
    if (braces < 0) {
      console.log(`Extra closing brace '}' at line ${lineNum}, col ${colNum}`);
    }
  }
}

console.log(`Final brace count (should be 0): ${braces}`);
