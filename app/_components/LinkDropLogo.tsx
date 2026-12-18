export function LinkDropLogo({variant='horizontal'}:{variant?:'horizontal'|'icon'}){
  return <span className="inline-flex items-center gap-2 text-xl font-semibold tracking-tight">
    <svg aria-hidden="true" width="34" height="34" viewBox="0 0 48 48"><rect width="48" height="48" rx="15" fill="#5949df"/><path d="M11 12h17a10 10 0 0 1 0 20h-7l-10 7z" fill="#fff"/><circle cx="28" cy="22" r="4" fill="#5949df"/></svg>
    {variant==='horizontal' && 'LinkDrop'}
  </span>;
}
