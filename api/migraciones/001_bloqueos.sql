-- Bloqueos que avisa la gente.
--
-- `celular` nunca es el número del celular: es HMAC-SHA256(clave, número), 32 bytes.

create table bloqueos (
  id integer generated always as identity primary key,
  tipo text not null
    check (tipo in ('bloqueo', 'marcha', 'obras', 'accidente', 'derrumbe', 'feria')),
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  -- Quién lo avisó primero. Solo sirve para limitar cuántos avisa cada celular por hora.
  celular bytea not null check (octet_length(celular) = 32),
  creado timestamptz not null default now()
);

create index bloqueos_por_celular on bloqueos (celular, creado);

-- Un celular, un voto por bloqueo: lo asegura la clave primaria. Vale el último.
create table votos (
  bloqueo integer not null references bloqueos on delete cascade,
  celular bytea not null check (octet_length(celular) = 32),
  sigue boolean not null,
  momento timestamptz not null default now(),
  primary key (bloqueo, celular)
);

create index votos_por_momento on votos (momento);
create index votos_por_celular on votos (celular, momento);

-- Cuánto dura un bloqueo si nadie lo confirma. En un solo lugar.
create function duracion_de_bloqueo() returns interval
  language sql immutable
  return interval '3 hours';

-- El estado no se guarda: sale de contar los votos cada vez que se pregunta.
create view bloqueos_con_estado as
select
  b.id,
  b.tipo,
  b.lat,
  b.lon,
  b.creado,
  v.a_favor,
  v.en_contra,
  v.vence,
  case
    -- Quien lo avisó se arrepintió y nadie más lo vio.
    when v.a_favor = 0 then 'levantado'
    -- Tres como mínimo: de una misma red cuentan dos celulares (ver src/votantes.ts), así que una sola no alcanza.
    when v.en_contra >= greatest(v.a_favor, 3) then 'levantado'
    when v.vence <= now() then 'levantado'
    when v.a_favor >= 2 then 'confirmado'
    else 'sin-confirmar'
  end as estado
from bloqueos b
cross join lateral (
  select
    count(*) filter (where sigue)::integer as a_favor,
    count(*) filter (where not sigue)::integer as en_contra,
    max(momento) filter (where sigue) + duracion_de_bloqueo() as vence
  from votos
  where bloqueo = b.id
) v;

-- El segundo filtro no cambia el resultado: evita contar los votos de todo el historial, porque
-- un bloqueo sin votos recientes ya venció.
create view bloqueos_vigentes as
select *
from bloqueos_con_estado
where estado <> 'levantado'
  and id in (select bloqueo from votos where momento > now() - duracion_de_bloqueo());

-- Cada cambio en los votos despierta a todos los servidores (ver src/vigia.ts). El mensaje va
-- vacío: quien lo recibe vuelve a leer la vista. PostgreSQL lo entrega recién al confirmar la
-- transacción, así que nadie lee antes de tiempo.
create function avisar_cambio_de_bloqueos() returns trigger
  language plpgsql as $$
begin
  perform pg_notify('bloqueos', '');
  return null;
end
$$;

create trigger votos_cambiaron
  after insert or update or delete on votos
  for each statement execute function avisar_cambio_de_bloqueos();
