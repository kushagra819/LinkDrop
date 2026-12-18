'use client';
import Link from 'next/link';
export default function ErrorPage({reset}:{reset:()=>void}){
 return <main className="mx-auto max-w-xl p-10">
 <h1 className="text-2xl font-semibold">This page couldn’t load</h1>
 <p className="my-5">Check your connection and try again. If you were saving a change, check the latest records before repeating it.</p>
 <button className="rounded-lg bg-indigo-700 px-5 py-3 text-white" onClick={reset}>Try again</button>
 <Link className="ml-5 underline" href="/">Return home</Link></main>
}
