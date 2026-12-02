ALTER TABLE "Internacoes"
  ADD COLUMN "municipio_atendimento" VARCHAR(120),
  ADD COLUMN "chave_legado" VARCHAR(64);

UPDATE "Internacoes" i
SET "municipio_atendimento" = p."municipio"
FROM "Pacientes" p
WHERE p."id" = i."paciente_id";

CREATE UNIQUE INDEX "Internacoes_chave_legado_key" ON "Internacoes"("chave_legado");

CREATE FUNCTION preencher_municipio_atendimento() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."municipio_atendimento" IS NULL
     OR (TG_OP = 'UPDATE' AND NEW."paciente_id" IS DISTINCT FROM OLD."paciente_id") THEN
    SELECT "municipio" INTO NEW."municipio_atendimento" FROM "Pacientes" WHERE "id" = NEW."paciente_id";
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "Internacoes_municipio_atendimento"
BEFORE INSERT OR UPDATE OF "paciente_id" ON "Internacoes"
FOR EACH ROW EXECUTE FUNCTION preencher_municipio_atendimento();

ALTER TABLE "Internacoes"
  ADD CONSTRAINT "Internacoes_custo_aih_nao_negativo"
    CHECK ("custo_aih" >= 0) NOT VALID,
  ADD CONSTRAINT "Internacoes_status_datas_coerentes"
    CHECK (
      ("status" = 'Internado' AND "data_alta" IS NULL)
      OR ("status" = 'Alta' AND "data_alta" IS NOT NULL AND "data_alta" >= "data_internacao")
    ) NOT VALID;

CREATE TABLE "Auditoria" (
  "id" SERIAL PRIMARY KEY,
  "instante" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "ator" VARCHAR(80) NOT NULL,
  "acao" VARCHAR(16) NOT NULL,
  "recurso" VARCHAR(120) NOT NULL,
  "registro_id" INTEGER
);

CREATE INDEX "Auditoria_instante_idx" ON "Auditoria"("instante");
