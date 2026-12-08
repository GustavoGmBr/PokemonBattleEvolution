import { useCallback, useEffect, useMemo, useState } from 'react';
import { GMAX_MOVES, Z_MOVES, zUltimate,
  arenaMoves, bugMoves, cooldownFor, darkMoves, dragonMoves, electricMoves, fairyMoves, fightingMoves, fireMoves, flyingMoves, ghostMoves, grassMoves, groundMoves, iceMoves, normalMoves, poisonMoves, psychicMoves, rockMoves, steelMoves, waterMoves,
  type Walls,
} from '@pokesim-evolution/engine';
import { battleMoves, getBattleSpecies } from '@pokesim-evolution/data/battle-data';
import { pokedexEntries } from '@pokesim-evolution/data/pokedex';
import { TYPE_LABELS } from '@/lib/battle/typechart';
import { biomeOfType, bossScenery, bossZone, stadiumScenery, wallsOf, wildScenery } from '@/lib/arena-scenery';
import { speciesOfForm,
  buildTest, defaultMoves, fullKit, leaderOf, leaders, nameOf, savedTeam, saveTeam, speciesKit, loadoutOf, TEAM_SIZE, testKinds, type Test, type TestKind,
} from '@/lib/arena-modes';
import { trainerSprites } from '@/lib/trainer-sprites';
import { ArenaView, AreaMark, powerLabel, seconds, type ArenaScene } from './arena-view';
import { schemeOf } from '@/lib/battle-controls';
import { useSettings } from '@/lib/settings';
import '@/styles/realtime-arena.css';

/** O cenário de cada modo de teste, como é no jogo: o desenho e os obstáculos. */
function testScenery(test: Test, kind: TestKind, foes: number): { backdrop: HTMLCanvasElement; walls: Walls | null } | null {
  if (kind === 'treino') return null;
  if (kind === 'ginasio') {
    const gym = leaderOf(test.leader);
    return { backdrop: stadiumScenery(gym.type === 'champion' ? getBattleSpecies(gym.team.at(-1)!)!.types[0]! : gym.type), walls: null };
  }
  const type = getBattleSpecies(test.species)!.types[0]!;
  if (kind === 'chefe') return { backdrop: bossScenery(type), walls: wallsOf(bossZone(type)) };
  // Selvagem: um ponto qualquer da zona onde essa espécie moraria.
  return wildScenery(biomeOfType(type), 20 + Math.random() * 56, 14 + Math.random() * 28, foes);
}

function testIntro() {
  const trainer = trainerSprites.find((one) => one.id.endsWith('ethan_default')) ?? trainerSprites[0];
  return trainer ? { trainerUrl: trainer.url, trainerName: 'Você' } : null;
}

const testBalls = [
  { id: 'poke-ball', label: 'Poké' }, { id: 'great-ball', label: 'Great' }, { id: 'ultra-ball', label: 'Ultra' },
  { id: 'net-ball', label: 'Rede' }, { id: 'dusk-ball', label: 'Crepúsculo' }, { id: 'master-ball', label: 'Mestra' },
];
const noBalls: typeof testBalls = [];
const leaderGroups = [...new Set(leaders.map((leader) => leader.group))];
/** Uma opção por espécie, montada uma vez só. */
const speciesOptions = pokedexEntries.filter((entry) => getBattleSpecies(entry.id)).map((entry) => (
  <option key={entry.id} value={entry.id}>{entry.id}. {entry.displayName} ({entry.types.map((type) => TYPE_LABELS[type as keyof typeof TYPE_LABELS]).join(' / ')})</option>
));

/** Lotes de golpes já animados, para a lista de revisão. */
const batches = [
  { label: 'Fogo', names: fireMoves.map((move) => move.name) },
  { label: 'Água', names: waterMoves.map((move) => move.name) },
  { label: 'Planta', names: grassMoves.map((move) => move.name) },
  { label: 'Elétrico', names: electricMoves.map((move) => move.name) },
  { label: 'Gelo', names: iceMoves.map((move) => move.name) },
  { label: 'Pedra', names: rockMoves.map((move) => move.name) },
  { label: 'Fantasma', names: ghostMoves.map((move) => move.name) },
  { label: 'Fada', names: fairyMoves.map((move) => move.name) },
  { label: 'Terra', names: groundMoves.map((move) => move.name) },
  { label: 'Dragão', names: dragonMoves.map((move) => move.name) },
  { label: 'Voador', names: flyingMoves.map((move) => move.name) },
  { label: 'Veneno', names: poisonMoves.map((move) => move.name) },
  { label: 'Inseto', names: bugMoves.map((move) => move.name) },
  { label: 'Aço', names: steelMoves.map((move) => move.name) },
  { label: 'Sombrio', names: darkMoves.map((move) => move.name) },
  { label: 'Lutador', names: fightingMoves.map((move) => move.name) },
  { label: 'Psíquico', names: psychicMoves.map((move) => move.name) },
  { label: 'Normal', names: normalMoves.map((move) => move.name) },
];
/** Z-moves e golpes G-Max (as duas formas do Toxtricity usam o mesmo golpe). */
const specials = [
  { label: 'Z-moves', kind: 'z' as const, list: Object.entries(Z_MOVES).map(([key, def]) => ({ key, def })) },
  { label: 'G-Max', kind: 'gmax' as const, list: Object.entries(GMAX_MOVES).filter(([key]) => key !== 'toxtricity-low-key-gmax').map(([key, def]) => ({ key, def })) },
];
const batchOf = (name: string) => batches.find((batch) => batch.names.includes(name))!;
/** Recarga total do golpe para um Pokémon com este Speed base. */
const totalCooldown = (name: string, id: number) => seconds(cooldownFor(loadoutOf(name), getBattleSpecies(id)!.baseStats.spe));

export function RealtimeArenaScreen() {
  const [test, setTest] = useState<Test>({ kind: 'treino', species: 1, size: 4, leader: leaders[0]!.key });
  const [round, setRound] = useState(0);
  const [fights, setFights] = useState(false);
  const [team, setTeam] = useState(savedTeam);
  /** posição da equipe que está sendo editada e começa em campo */
  const [editing, setEditing] = useState(0);
  /** montar a equipe e os golpes ou só ver as animações */
  const [building, setBuilding] = useState(true);
  /** espaço que recebe o próximo golpe escolhido */
  const [picking, setPicking] = useState(0);
  const [search, setSearch] = useState('');
  /** golpe sendo demonstrado na tecla 1; `all` segue para o próximo sozinho */
  const [demo, setDemo] = useState<{ name: string; all: boolean } | null>(null);
  /** ultimate sendo demonstrada: a chave é o tipo (Z-move) ou a forma Gigantamax */
  const [special, setSpecial] = useState<{ kind: 'z' | 'gmax'; key: string } | null>(null);
  const member = team[editing] ?? team[0]!;
  /** a equipe em campo; na demonstração, só o editado, com o golpe mostrado no primeiro espaço */
  const lineup = useMemo(() => {
    if (special) {
      const id = special.kind === 'gmax' ? speciesOfForm(special.key) ?? member.id : member.id;
      return [{ id, moves: fullKit(id) }];
    }
    return demo ? [{ id: member.id, moves: [demo.name, ...member.moves.slice(1)] }] : team;
  }, [team, member, demo, special]);
  /** quem começa a luta é o que está sendo editado */
  const lead = demo || special ? 0 : Math.max(0, team.indexOf(member));
  const [auto, setAuto] = useState(false);
  const { controls } = useSettings();

  const setup = useCallback((): ArenaScene => {
    const showing = !!demo || !!special;
    const kind = showing ? 'treino' : test.kind;
    const preview = special?.kind === 'z' ? zUltimate(special.key, [], getBattleSpecies(lineup[0]!.id)!.baseStats) : undefined;
    const built = buildTest(showing ? { ...test, kind } : test, lineup, !showing && fights, lead, preview);
    const scenery = testScenery(test, kind, built.arena.foes.length);
    built.arena.walls = scenery?.walls ?? null;
    return {
      arena: built.arena, foes: built.foes, title: built.title, demo: showing,
      demoUltimate: !!special, demoForm: special?.kind === 'gmax' ? special.key : undefined,
      backdrop: scenery?.backdrop, intro: kind === 'treino' ? null : testIntro(),
    };
  }, [test, round, lineup, lead, demo, special, fights]); // eslint-disable-line react-hooks/exhaustive-deps

  function show(name: string, all = false) {
    setSpecial(null);
    setDemo({ name, all });
  }

  /** Muda a equipe e guarda no navegador. */
  function changeTeam(next: typeof team) {
    setSpecial(null);
    setDemo(null);
    setTeam(next);
    saveTeam(next);
  }
  const equip = (moves: readonly string[]) => changeTeam(team.map((one) => (one === member ? { ...one, moves } : one)));

  /** Põe o golpe no espaço escolhido; se já estava em outro, os dois trocam de lugar. */
  function put(name: string) {
    const names = [...member.moves];
    const old = names.indexOf(name);
    if (old >= 0) names[old] = names[picking]!;
    names[picking] = name;
    equip(names);
    setPicking((picking + 1) % names.length);
  }

  function chooseKind(kind: TestKind) {
    setDemo(null);
    setTest((value) => ({ ...value, kind }));
    setFights(kind !== 'treino');
  }

  useEffect(() => {
    if (!demo?.all) return;
    const { names } = batchOf(demo.name);
    const next = names[names.indexOf(demo.name) + 1];
    const timer = window.setTimeout(() => {
      if (next) show(next, true);
      else setDemo({ name: demo.name, all: false });
    }, 1900 + arenaMoves.get(demo.name)!.windup * 1000);
    return () => window.clearTimeout(timer);
  }, [demo]);

  const gym = test.kind === 'ginasio' ? leaderOf(test.leader) : null;
  const foeIds = gym ? gym.team : [test.species];
  const wild = test.kind === 'selvagem' || test.kind === 'horda';

  return (
    <main className="rt-arena">
      <header>
        <h1>Arena de teste</h1>
        <label>
          Modo
          <select value={test.kind} onChange={(event) => { chooseKind(event.target.value as TestKind); event.target.blur(); }}>
            {testKinds.map((kind) => <option key={kind.id} value={kind.id}>{kind.label}</option>)}
          </select>
        </label>
        {gym ? (
          <label>
            Líder
            <select value={test.leader} onChange={(event) => { setTest({ ...test, leader: event.target.value }); event.target.blur(); }}>
              {leaderGroups.map((group) => (
                <optgroup key={group} label={group}>
                  {leaders.filter((leader) => leader.group === group).map((leader) => <option key={leader.key} value={leader.key}>{leader.name} (Nv. {leader.level})</option>)}
                </optgroup>
              ))}
            </select>
          </label>
        ) : (
          <label>
            Inimigo
            <select value={test.species} onChange={(event) => { setTest({ ...test, species: Number(event.target.value) }); event.target.blur(); }}>
              {speciesOptions}
            </select>
          </label>
        )}
        {test.kind === 'horda' && (
          <label>
            Tamanho
            <select value={test.size} onChange={(event) => { setTest({ ...test, size: Number(event.target.value) }); event.target.blur(); }}>
              {[3, 4, 5, 6].map((size) => <option key={size}>{size}</option>)}
            </select>
          </label>
        )}
        <label className="rt-auto">
          <input type="checkbox" checked={auto} onChange={(event) => { setAuto(event.target.checked); event.target.blur(); }} />
          Auto battle (T)
        </label>
        <label>
          <input type="checkbox" checked={fights} onChange={(event) => { setFights(event.target.checked); event.target.blur(); }} />
          Inimigo revida
        </label>
        <button type="button" onClick={(event) => { setRound((value) => value + 1); event.currentTarget.blur(); }}>Recomeçar (R)</button>
        <a href="#">Voltar</a>
      </header>
      <div className="rt-body">
        <ArenaView setup={setup} auto={auto} onToggleAuto={() => setAuto((value) => !value)} onRestart={() => setRound((value) => value + 1)}
          balls={wild && !demo ? testBalls : noBalls}>
          <p>
            {[...new Set(foeIds)].map((id) => `${nameOf(id)}: ${speciesKit(id, gym?.level).map((name) => battleMoves.get(name)!.displayName).join(', ') || 'Tackle'}`).join(' · ')}.<br />
            {schemeOf(controls).help} Esc cancela a mira.
          </p>
        </ArenaView>
        <aside className="rt-review">
          <div className="rt-modes">
            <button type="button" aria-pressed={building} onClick={(event) => { setBuilding(true); setDemo(null); setSpecial(null); event.currentTarget.blur(); }}>Equipe</button>
            <button type="button" aria-pressed={!building} onClick={(event) => { setBuilding(false); event.currentTarget.blur(); }}>Ver animações</button>
          </div>
          {building && (
            <>
              <p>Escolha quem editar. Ele começa a luta.</p>
              <div className="rt-slots">
                {team.map((one, i) => (
                  <button key={i} type="button" aria-pressed={one === member} onClick={(event) => { setEditing(i); setDemo(null); setSpecial(null); event.currentTarget.blur(); }}>
                    {nameOf(one.id)}
                  </button>
                ))}
              </div>
              <select aria-label="Espécie" value={member.id} onChange={(event) => {
                const id = Number(event.target.value);
                changeTeam(team.map((one) => (one === member ? { id, moves: fullKit(id) } : one)));
                event.target.blur();
              }}>
                {speciesOptions}
              </select>
              <div className="rt-slots">
                <button type="button" disabled={team.length >= TEAM_SIZE} onClick={(event) => {
                  changeTeam([...team, { id: member.id, moves: member.moves }]);
                  setEditing(team.length);
                  event.currentTarget.blur();
                }}>+ Adicionar</button>
                <button type="button" disabled={team.length <= 1} onClick={(event) => {
                  changeTeam(team.filter((one) => one !== member));
                  setEditing(0);
                  event.currentTarget.blur();
                }}>Remover</button>
              </div>
              <p>Golpes de {nameOf(member.id)}: escolha o espaço e clique no golpe.</p>
              <div className="rt-slots">
                {member.moves.map((name, slot) => (
                  <button key={slot} type="button" aria-pressed={picking === slot} title={battleMoves.get(name)!.displayName}
                    onClick={(event) => { setPicking(slot); event.currentTarget.blur(); }}>
                    {slot + 1}. {battleMoves.get(name)!.displayName}
                  </button>
                ))}
              </div>
              <button type="button" onClick={(event) => { equip(fullKit(member.id)); event.currentTarget.blur(); }}>Golpes da espécie</button>
              <button type="button" onClick={(event) => { equip(defaultMoves()); setPicking(0); event.currentTarget.blur(); }}>Golpes de exemplo</button>
            </>
          )}
          {!building && specials.map((group) => (
            <details key={group.label}>
              <summary>{group.label} ({group.list.length})</summary>
              {group.list.map(({ key, def }) => (
                <button key={key} type="button" aria-pressed={special?.key === key}
                  onClick={(event) => { setDemo(null); setSpecial({ kind: group.kind, key }); setRound((value) => value + 1); event.currentTarget.blur(); }}>
                  {def.label}
                  <small>{TYPE_LABELS[def.type as keyof typeof TYPE_LABELS]}{group.kind === 'gmax' ? ` · ${nameOf(speciesOfForm(key)!)}` : ''}</small>
                </button>
              ))}
            </details>
          ))}
          <input type="search" placeholder="Buscar golpe" aria-label="Buscar golpe" value={search} onChange={(event) => setSearch(event.target.value)} />
          {batches.map((batch) => {
            const query = search.trim().toLowerCase();
            const names = query ? batch.names.filter((name) => battleMoves.get(name)!.displayName.toLowerCase().includes(query)) : batch.names;
            if (!names.length) return null;
            const playing = demo?.all === true && batchOf(demo.name) === batch;
            return (
              // A chave muda com a busca para os grupos abrirem e fecharem junto com ela.
              <details key={`${batch.label}-${query ? 'busca' : 'todos'}`} open={query ? true : undefined}>
                <summary>{batch.label} ({names.length})</summary>
                {!building && (
                  <button type="button" onClick={(event) => {
                    if (playing) setDemo({ name: demo.name, all: false });
                    else show(batch.names[0]!, true);
                    event.currentTarget.blur();
                  }}>{playing ? 'Parar' : '▶ Ver em sequência'}</button>
                )}
                {names.map((name) => (
                  <button key={name} type="button" aria-pressed={building ? member.moves.includes(name) : demo?.name === name}
                    onClick={(event) => { if (building) put(name); else show(name); event.currentTarget.blur(); }}>
                    {battleMoves.get(name)!.displayName}
                    <small>{powerLabel(name)} · ⏱ {totalCooldown(name, member.id)} <AreaMark name={name} /></small>
                  </button>
                ))}
              </details>
            );
          })}
        </aside>
      </div>
    </main>
  );
}
