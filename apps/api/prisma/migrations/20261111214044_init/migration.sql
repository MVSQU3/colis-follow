-- CreateEnum
CREATE TYPE "Role" AS ENUM ('CLIENT', 'TRANSITAIRE');

-- CreateEnum
CREATE TYPE "Mode" AS ENUM ('AERIEN', 'MARITIME');

-- CreateEnum
CREATE TYPE "Statut" AS ENUM ('RECU_EN_CHINE', 'EXPEDIE', 'EN_TRANSIT', 'ARRIVE_PORT_AEROPORT', 'DEDOUANE', 'PRET_A_RETIRER', 'LIVRE');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "role" "Role" NOT NULL,
    "nom" TEXT NOT NULL,
    "telephone" TEXT NOT NULL,
    "motDePasseHash" TEXT NOT NULL,
    "nomEntreprise" TEXT,
    "creeLe" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Colis" (
    "id" UUID NOT NULL,
    "codeSuivi" TEXT NOT NULL,
    "transitaireId" UUID NOT NULL,
    "nomClient" TEXT NOT NULL,
    "telephoneClient" TEXT NOT NULL,
    "mode" "Mode" NOT NULL,
    "identifiantTransport" TEXT,
    "datePrevueInitiale" DATE NOT NULL,
    "datePrevueCourante" DATE NOT NULL,
    "statut" "Statut" NOT NULL DEFAULT 'RECU_EN_CHINE',
    "retardNotifieLe" TIMESTAMPTZ(3),
    "livreLe" TIMESTAMPTZ(3),
    "creeLe" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "misAJourLe" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Colis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EvenementStatut" (
    "id" UUID NOT NULL,
    "colisId" UUID NOT NULL,
    "statut" "Statut" NOT NULL,
    "date" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "auteurId" UUID NOT NULL,

    CONSTRAINT "EvenementStatut_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReportDate" (
    "id" UUID NOT NULL,
    "colisId" UUID NOT NULL,
    "ancienneDate" DATE NOT NULL,
    "nouvelleDate" DATE NOT NULL,
    "raison" TEXT NOT NULL,
    "date" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "auteurId" UUID NOT NULL,

    CONSTRAINT "ReportDate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ColisLien" (
    "id" UUID NOT NULL,
    "colisId" UUID NOT NULL,
    "clientId" UUID NOT NULL,
    "rattacheLe" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ColisLien_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RefreshToken" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "empreinte" TEXT NOT NULL,
    "expireLe" TIMESTAMPTZ(3) NOT NULL,
    "revoqueLe" TIMESTAMPTZ(3),
    "creeLe" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_telephone_key" ON "User"("telephone");

-- CreateIndex
CREATE UNIQUE INDEX "Colis_codeSuivi_key" ON "Colis"("codeSuivi");

-- CreateIndex
CREATE INDEX "Colis_transitaireId_idx" ON "Colis"("transitaireId");

-- CreateIndex
CREATE INDEX "EvenementStatut_colisId_date_idx" ON "EvenementStatut"("colisId", "date");

-- CreateIndex
CREATE INDEX "ReportDate_colisId_date_idx" ON "ReportDate"("colisId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "ColisLien_colisId_key" ON "ColisLien"("colisId");

-- CreateIndex
CREATE INDEX "ColisLien_clientId_idx" ON "ColisLien"("clientId");

-- CreateIndex
CREATE UNIQUE INDEX "RefreshToken_empreinte_key" ON "RefreshToken"("empreinte");

-- CreateIndex
CREATE INDEX "RefreshToken_userId_idx" ON "RefreshToken"("userId");

-- AddForeignKey
ALTER TABLE "Colis" ADD CONSTRAINT "Colis_transitaireId_fkey" FOREIGN KEY ("transitaireId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EvenementStatut" ADD CONSTRAINT "EvenementStatut_colisId_fkey" FOREIGN KEY ("colisId") REFERENCES "Colis"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EvenementStatut" ADD CONSTRAINT "EvenementStatut_auteurId_fkey" FOREIGN KEY ("auteurId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportDate" ADD CONSTRAINT "ReportDate_colisId_fkey" FOREIGN KEY ("colisId") REFERENCES "Colis"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportDate" ADD CONSTRAINT "ReportDate_auteurId_fkey" FOREIGN KEY ("auteurId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ColisLien" ADD CONSTRAINT "ColisLien_colisId_fkey" FOREIGN KEY ("colisId") REFERENCES "Colis"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ColisLien" ADD CONSTRAINT "ColisLien_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
