'use strict';

const illustratedParts = {
  resistor: '<path d="M-48 0h96" stroke="#718792" stroke-width="5"/><rect x="-32" y="-13" width="64" height="26" rx="8" fill="#e1cb9f"/><path d="M-19-12v24m10-24v24m13-24v24m15-24v24" stroke="#874632" stroke-width="4"/>',
  battery: '<path fill="#8e613b" d="M-39-29h67l13 12v44l-13 9h-67z"/><rect x="-40" y="-30" width="71" height="59" rx="8" fill="#d7a747"/><path d="M-34-21h56v17h-56z" fill="#245361"/><text x="-6" y="13" text-anchor="middle" fill="#342a20" stroke="none">4,5 V</text><path d="M-40 0h-19m90 0h28" stroke="#ad8b59" stroke-width="8"/>',
  supply: '<path fill="#45697b" d="M-43-32h77l12 12v48H-43z"/><rect x="-34" y="-24" width="49" height="22" rx="4" fill="#173541"/><circle cx="28" cy="-11" r="8" fill="#b3c9cc"/><path d="M-18 17h36" stroke="#b3c9cc" stroke-width="5"/>',
  voltmeter: '<rect x="-38" y="-30" width="76" height="60" rx="10" fill="#d2a951"/><rect x="-30" y="-19" width="60" height="22" rx="4" fill="#1e3c3b"/><text x="0" y="22" text-anchor="middle" fill="#242b2a" stroke="none">V</text>',
  ammeter: '<rect x="-38" y="-30" width="76" height="60" rx="10" fill="#76a8be"/><rect x="-30" y="-19" width="60" height="22" rx="4" fill="#1e3c3b"/><text x="0" y="22" text-anchor="middle" fill="#242b2a" stroke="none">mA</text>',
  coil: '<path d="M-48 0h96" stroke="#65483a" stroke-width="7"/><path fill="#9b6847" d="M-33-14h66v28h-66z"/><path d="M-27 14l8-28m0 28 8-28m0 28 8-28m0 28 8-28m0 28 8-28m0 28 8-28m0 28 8-28" stroke="#ffba72" stroke-width="4"/><path d="M-35-20v40m70-40v40" stroke="#4c6570" stroke-width="7"/>',
  lamp: '<ellipse class="lamp-halo" cx="0" cy="-9" rx="46" ry="43"/><path fill="#8db1b4" d="M-38 13h76l8 9v14h-92V22z"/><rect x="-41" y="20" width="82" height="12" rx="4" fill="#497382"/><path d="M-12 21h24V2h-24z" fill="#c6a575"/><path class="lamp-glass" d="M-13 5c0-11-11-15-11-28a24 24 0 1 1 48 0C24-10 13-6 13 5z"/><path d="M-8 7l-4-24 8 5 4-5 4 5 8-5L8 7" fill="none" stroke="#725637" stroke-width="2.4"/>',
  switch: '<path fill="#8db1b4" d="M-46 4h92v25h-92z"/><path d="M-35 5h14m42 0h14" stroke="#b89566" stroke-width="7"/><path class="lever" d="M-30 4h60" stroke="#7899a5" stroke-width="7"/><circle cx="-30" cy="4" r="4" fill="#e1cf9d"/>',
  button: '<rect x="-43" y="-8" width="86" height="36" rx="7" fill="#8db1b4"/><rect x="-19" y="-14" width="38" height="21" rx="5" fill="#537884"/><rect class="plunger" x="-14" y="-31" width="28" height="22" rx="6" fill="#ce7857"/>',
  changeover: '<rect x="-44" y="-27" width="88" height="56" rx="7" fill="#8db1b4"/><path class="change-lever" d="M-28 0 26-15" stroke="#c1a477" stroke-width="7"/><circle cx="25" cy="-15" r="5" fill="#d6b983"/><circle cx="25" cy="15" r="5" fill="#d6b983"/>',
  junction: '<circle r="23" fill="#7fa3a6"/><circle r="14" fill="#234959"/>',
  buzzer: '<path fill="#506c78" d="M-34-3h68v26h-68z"/><ellipse cy="-4" rx="34" ry="26" fill="#a5bec3"/><ellipse cy="-4" rx="15" ry="12" fill="#2f5663"/><circle cy="-4" r="4" fill="#e7c084"/><path class="effect" d="M-18-32q18-17 36 0M-25-38q25-21 50 0" fill="none" stroke="#af6629" stroke-width="3"/>',
  motor: '<rect x="-33" y="-24" width="66" height="47" rx="8" fill="#85a6af"/><path d="M-18-17v33m8-33v33m8-33v33" stroke="#4b6c77" stroke-width="3"/><circle cx="23" r="18" fill="#d4b68a"/><path class="rotor" d="M23-13v26m-13-13h26" stroke="#4c6875" stroke-width="5"/>',
  fuse: '<rect x="-39" y="-12" width="78" height="24" rx="12" fill="#a9c5c6"/><path stroke="#b39063" stroke-width="8" d="M-39 0h17m44 0h17"/><path d="M-22 0h44" stroke="#704437" stroke-width="3"/>',
  sample: '<rect x="-41" y="-17" width="82" height="34" rx="8" fill="#d2bd92"/><path d="M-26 8l16-16m1 16L7-8m1 16L24-8" stroke="#946f50" stroke-width="3"/>',
};
const circuitSymbols = {
  resistor: '<path d="M-48 0h24m48 0h24"/><rect x="-24" y="-10" width="48" height="20"/>',
  battery: '<path d="M-48 0H-13 M13 0H48 M-13 -20V20 M13 -11V11"/><text x="-25" y="-14">+</text>',
  supply: '<path d="M-48 0h28m40 0h28m-28 0a20 20 0 1 1-40 0 20 20 0 1 1 40 0"/><text x="0" y="5" text-anchor="middle">=</text>',
  voltmeter: '<path d="M-48 0h28m40 0h28"/><circle r="20"/><text x="0" y="5" text-anchor="middle">V</text>',
  ammeter: '<path d="M-48 0h28m40 0h28"/><circle r="20"/><text x="0" y="5" text-anchor="middle">A</text>',
  coil: '<path d="M-48 0h16c0-15 16-15 16 0c0-15 16-15 16 0c0-15 16-15 16 0c0-15 16-15 16 0h16"/>',
  lamp: '<path d="M-48 0h28m40 0h28m-33-14-29 28m0-28 29 28"/><circle r="20"/>',
  switch: '<path d="M-48 0h19m58 0h19"/><path class="lever" d="M-29 0h58"/>',
  button: '<path d="M-48 0h19m58 0h19M0-28v12"/><path class="lever" d="M-29 0h58"/>',
  changeover: '<path d="M-48 0h20m55-15h20m-20 30h20"/><path class="change-lever" d="M-28 0 27-15"/>',
  junction: '<circle r="5" fill="currentColor"/>',
  buzzer: '<path d="M-48 0h28m40 0h28m-28 8a20 20 0 0 0-40 0z"/>',
  motor: '<path d="M-48 0h28m40 0h28"/><circle r="20"/><text x="0" y="5" text-anchor="middle">M</text>',
  fuse: '<path d="M-48 0h96"/><rect x="-24" y="-9" width="48" height="18"/>',
  sample: '<path d="M-48 0h24m48 0h24"/><rect x="-24" y="-9" width="48" height="18"/>',
};
function portPosition(type, index) {
  if (type === 'junction') return [0, 0];
  return index === 0 ? [-48, 0] : [48, type === 'changeover' ? (index === 1 ? -15 : 15) : 0];
}
