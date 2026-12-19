/*
  Permissions for the three sv-app apps on SQL Server. Run as a SQL admin (sysadmin or db owner).
  Safe to re-run. Check first what each login already has with:  .\deploy\deploy-sv-app.ps1 -CheckSql

  Databases and logins (already created):
    sv_admin_db  <- sv_admin_usr   (Admin)
    bol_db       <- bol_db_usr     (BoL)
    sales_db     <- sales_db_usr   (Daily Sales)
*/

-- 1) Each app owns its own database. db_owner is needed because the apps apply their own schema
--    changes (EF migrations) when they start. If your DBA won't give db_owner, use the alternative in 1b.
USE sv_admin_db;
IF USER_ID('sv_admin_usr') IS NULL CREATE USER sv_admin_usr FOR LOGIN sv_admin_usr;
ALTER ROLE db_owner ADD MEMBER sv_admin_usr;

USE bol_db;
IF USER_ID('bol_db_usr') IS NULL CREATE USER bol_db_usr FOR LOGIN bol_db_usr;
ALTER ROLE db_owner ADD MEMBER bol_db_usr;

USE sales_db;
IF USER_ID('sales_db_usr') IS NULL CREATE USER sales_db_usr FOR LOGIN sales_db_usr;
ALTER ROLE db_owner ADD MEMBER sales_db_usr;

/* 1b) Alternative to db_owner, per database (replace <db>/<user>):
   USE <db>;
   ALTER ROLE db_ddladmin    ADD MEMBER <user>;
   ALTER ROLE db_datareader  ADD MEMBER <user>;
   ALTER ROLE db_datawriter  ADD MEMBER <user>;
*/

-- 2) Admin reads BoL and Sales data for reports, and corrects it.
USE bol_db;
IF USER_ID('sv_admin_usr') IS NULL CREATE USER sv_admin_usr FOR LOGIN sv_admin_usr;
ALTER ROLE db_datareader ADD MEMBER sv_admin_usr;
ALTER ROLE db_datawriter ADD MEMBER sv_admin_usr;

USE sales_db;
IF USER_ID('sv_admin_usr') IS NULL CREATE USER sv_admin_usr FOR LOGIN sv_admin_usr;
ALTER ROLE db_datareader ADD MEMBER sv_admin_usr;
ALTER ROLE db_datawriter ADD MEMBER sv_admin_usr;

-- 3) BoL and Sales read Admin's shared tables (supervisors, stations, roles, settings). Read only.
USE sv_admin_db;
IF USER_ID('bol_db_usr')   IS NULL CREATE USER bol_db_usr   FOR LOGIN bol_db_usr;
IF USER_ID('sales_db_usr') IS NULL CREATE USER sales_db_usr FOR LOGIN sales_db_usr;

-- Only the shared tables, read only. The tables exist only after Admin has started once:
-- run this part after that (the script prints a reminder). Safe to re-run.
-- Note: the whole users table is granted, including password_hash, because the current code
-- (DirectoryCopySync) reads every users column. A column-limited grant would make BoL/Sales fail.
IF OBJECT_ID('dbo.users') IS NOT NULL
BEGIN
    DECLARE @u sysname;
    DECLARE c CURSOR LOCAL FOR SELECT name FROM (VALUES ('bol_db_usr'), ('sales_db_usr')) v(name);
    OPEN c; FETCH NEXT FROM c INTO @u;
    WHILE @@FETCH_STATUS = 0
    BEGIN
        EXEC('GRANT SELECT ON dbo.users TO ' + @u);
        EXEC('GRANT SELECT ON dbo.user_roles TO ' + @u);
        EXEC('GRANT SELECT ON dbo.roles TO ' + @u);
        EXEC('GRANT SELECT ON dbo.role_permissions TO ' + @u);
        EXEC('GRANT SELECT ON dbo.platforms TO ' + @u);
        EXEC('GRANT SELECT ON dbo.platform_operators TO ' + @u);
        EXEC('GRANT SELECT ON dbo.products TO ' + @u);
        EXEC('GRANT SELECT ON dbo.portal_settings TO ' + @u);
        EXEC('GRANT SELECT ON dbo.sales_report_settings TO ' + @u);
        FETCH NEXT FROM c INTO @u;
    END
    CLOSE c; DEALLOCATE c;
    PRINT 'Granted read on the shared sv_admin_db tables to bol_db_usr and sales_db_usr.';
END
ELSE PRINT 'sv_admin_db has no tables yet: start the Admin site once, then run section 3 again.';
