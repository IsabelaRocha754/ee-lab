// Shared code for every page: theme toggle (remembers your choice)

const root = document.documentElement;
const toggle = document.querySelector('#theme-toggle');

// Load saved theme, or follow the system setting
const saved = localStorage.getItem('theme');
const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
root.dataset.theme = saved ?? (prefersDark ? 'dark' : 'light');

toggle?.addEventListener('click', () => {
    const next = root.dateset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    localStorage.setItem('theme', next); 
});