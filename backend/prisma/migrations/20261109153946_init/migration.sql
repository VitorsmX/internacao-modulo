-- CreateEnum
CREATE TYPE "StatusInternacao" AS ENUM ('Internado', 'Alta');

-- CreateTable
CREATE TABLE "Clinicas" (
    "id" SERIAL NOT NULL,
    "nome" VARCHAR(100) NOT NULL,

    CONSTRAINT "Clinicas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Pacientes" (
    "id" SERIAL NOT NULL,
    "nome" VARCHAR(200) NOT NULL,
    "cpf_cns" VARCHAR(20) NOT NULL,
    "municipio" VARCHAR(120) NOT NULL,

    CONSTRAINT "Pacientes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Internacoes" (
    "id" SERIAL NOT NULL,
    "paciente_id" INTEGER NOT NULL,
    "clinica_id" INTEGER NOT NULL,
    "data_internacao" DATE NOT NULL,
    "data_alta" DATE,
    "tipo_alta" VARCHAR(100),
    "status" "StatusInternacao" NOT NULL,

    CONSTRAINT "Internacoes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Clinicas_nome_key" ON "Clinicas"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "Pacientes_cpf_cns_key" ON "Pacientes"("cpf_cns");

-- CreateIndex
CREATE INDEX "Internacoes_paciente_id_idx" ON "Internacoes"("paciente_id");

-- CreateIndex
CREATE INDEX "Internacoes_clinica_id_idx" ON "Internacoes"("clinica_id");

-- CreateIndex
CREATE INDEX "Internacoes_data_internacao_idx" ON "Internacoes"("data_internacao");

-- CreateIndex
CREATE INDEX "Internacoes_status_idx" ON "Internacoes"("status");

-- AddForeignKey
ALTER TABLE "Internacoes" ADD CONSTRAINT "Internacoes_paciente_id_fkey" FOREIGN KEY ("paciente_id") REFERENCES "Pacientes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Internacoes" ADD CONSTRAINT "Internacoes_clinica_id_fkey" FOREIGN KEY ("clinica_id") REFERENCES "Clinicas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
