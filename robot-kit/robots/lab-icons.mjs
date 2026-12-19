const lines={
 trail:'M4 17c0-10 16 1 16-10M8 4h5M3 9V6m9 13h4m5-4v3M4 17a2 2 0 1 0 .01 0M20 3a2 2 0 1 0 .01 0',
 span:'M2 3v18M22 3v18M2 12h20M7 7l-5 5 5 5M17 7l5 5-5 5',
 book:'M12 6C9 3 5 3 2 4v15c4-1 7 0 10 2 3-2 7-3 10-2V4c-3-1-7-1-10 2v15',
 down:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
 fit:'M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5M9 9h6v6H9z',
 lens:'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM15 15l6 6M10.5 7.5v6m-3-3h6',
 cube:'M12 2 3.5 7v10l8.5 5 8.5-5V7ZM4 7l8 5 8-5M12 12v10',
 ruler:'M3 15 15 3l6 6L9 21ZM12 6l3 3M9 9l2 2M6 12l3 3',
 pin:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Zm-6 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM12 1v4m0 14v4M1 12h4m14 0h4',
 orbit:'M16 11V7l4-1M16 7c5 1 6 3 6 5 0 3-5 6-10 6S2 15 2 12c0-2 2-4 6-5M12 3v18',
 prev:'M5 5v14M18 5l-10 7 10 7Z',next:'M19 5v14M6 5l10 7-10 7Z',
 play:'M7 4 20 12 7 20Z',pause:'M7 5h3v14H7ZM15 5h3v14h-3Z',
 loop:'M6 6h12l-3-3m3 3-3 3M18 18H6l3 3m-3-3 3-3M5 6a3 3 0 0 0-2 3v4m16 5a3 3 0 0 0 2-3v-4',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15 15l6 6',
 keyboard:'M2 5h20v14H2zM6 9h.2m3.8 0h.2m3.8 0h.2m3.8 0h.2M6 12h.2m3.8 0h.2m3.8 0h.2m3.8 0h.2M8 15h8',
 arrow:'M4 12h16m-6-6 6 6-6 6',link:'M5 19 19 5M8 5h11v11'
}
export const icon=(kind,w=['keyboard','search','book','down'].includes(kind)?17:kind==='arrow'||kind==='link'?14:20)=>
 '<svg aria-hidden="true" viewBox="0 0 24 24" width="'+w+'" height="'+w+'" fill="'+(['play','pause'].includes(kind)?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="'+lines[kind]+'"/></svg>'
