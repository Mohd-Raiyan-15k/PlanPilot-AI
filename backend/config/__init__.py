# Lets Django use PyMySQL (pure Python) instead of mysqlclient -> no C build tools needed.
try:
    import pymysql
    pymysql.version_info = (2, 2, 1, "final", 0)
    pymysql.install_as_MySQLdb()
except ImportError:
    pass
