-- AlterTable
ALTER TABLE "Pacientes"
ADD COLUMN "data_nascimento" DATE,
ADD COLUMN "genero" VARCHAR(24);

-- AlterTable
ALTER TABLE "Internacoes"
ADD COLUMN "solicitante" VARCHAR(120),
ADD COLUMN "data_avaliacao" DATE,
ADD COLUMN "meio" VARCHAR(80),
ADD COLUMN "prestador" VARCHAR(120),
ADD COLUMN "carater" VARCHAR(80),
ADD COLUMN "cid" VARCHAR(200),
ADD COLUMN "custo_aih" DECIMAL(12, 2);
