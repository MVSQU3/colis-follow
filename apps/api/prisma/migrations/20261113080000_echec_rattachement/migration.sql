-- CreateTable
CREATE TABLE "EchecRattachement" (
    "clientId" UUID NOT NULL,
    "echecs" INTEGER NOT NULL DEFAULT 0,
    "bloqueJusquA" TIMESTAMPTZ(3),
    "dernierEchecLe" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EchecRattachement_pkey" PRIMARY KEY ("clientId")
);

-- CreateIndex
CREATE INDEX "Colis_telephoneClient_idx" ON "Colis"("telephoneClient");

-- AddForeignKey
ALTER TABLE "EchecRattachement" ADD CONSTRAINT "EchecRattachement_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
