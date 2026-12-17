// The editor's code blocks load Prism language files that expect a global
// Prism, and the bundler can run them before Prism itself ("Prism is not
// defined"). Importing Prism from this module, first in MarkdownEditor, runs
// it before them; importing it directly in MarkdownEditor does not.
import 'prismjs';
