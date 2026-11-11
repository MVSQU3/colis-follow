-- CreateTable
CREATE TABLE "EchecConnexion" (
    "telephone" TEXT NOT NULL,
    "echecs" INTEGER NOT NULL DEFAULT 0,
    "bloqueJusquA" TIMESTAMPTZ(3),
    "dernierEchecLe" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EchecConnexion_pkey" PRIMARY KEY ("telephone")
);
